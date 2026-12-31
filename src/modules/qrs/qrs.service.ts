import { QR_STATE_TOTALS, qrStateFields } from './qr-state';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Model, Types } from 'mongoose';

import { CustomHttpException } from 'src/core/exceptions';
import { RedisService } from 'src/providers/redis/redis.service';
import { ExcelService } from 'src/providers/excel/excel.service';
import { MailService } from 'src/providers/mail/mail.service';

import { QR_MODEL, QRDocument } from './entity/qr.entity';
import { ORDER_MODEL, OrderDocument } from './entity/order.entity';
import { FINANCE_MODEL, FinanceDocument } from './entity/finance.entity';

import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { GetQRCodes } from './dto/get-qr.dto';
import { generateUUID } from 'src/utils/helper';
import {
  escapeRegex,
  maskQrId,
  toObjectId,
} from 'src/core/security/security.utils';
import { isUploadedImage } from 'src/core/uploads/uploaded-files';
import { dayRange } from 'src/common/dto/date-range.dto';
import {
  COUNTER_MODEL,
  CounterDocument,
} from 'src/providers/queue/entity/counter.entity';
import { OrderQueryDTO } from './dto/order-query.dto';
import { UpdateBaseAmountDTO } from './dto/update-base-amount.dto';
import { PlannedShare, RewardType } from './reward-plan';

@Injectable()
export class QrsService {
  constructor(
    @InjectModel(QR_MODEL) private qrModel: Model<QRDocument>,
    @InjectModel(ORDER_MODEL) private orderModel: Model<OrderDocument>,
    @InjectModel(FINANCE_MODEL) private financeModel: Model<FinanceDocument>,
    @InjectModel(COUNTER_MODEL) private counterModel: Model<CounterDocument>,

    @InjectQueue('qr-code') private readonly qrQueue: Queue,
    private readonly redisService: RedisService,
    private readonly mailService: MailService,
    private readonly excelService: ExcelService,
  ) {}

  async createQROrder({
    userId,
    ...campaign
  }: {
    userId: string;
    product: Types.ObjectId;
    productName: string;
    outletName?: string;
    bannerUrl: string;
    logoUrl: string;
    quantity: number;
    baseAmount: number;
    qrAmount: number;
    rewardType: RewardType;
    rewardBudget?: number;
    rewardShares?: PlannedShare[];
    qrCharge: number;
    gstCharges: number;
    totalCharge: number;
  }) {
    return this.orderModel.create({
      ...campaign,
      orderId: await this.getOrderId(),
      baseUrl: `${process.env.APP_URL}/qr/callback`,
      processed: false,
      isActive: true,
      user: new Types.ObjectId(userId),
    });
  }

  async generateMultipleQR(
    userId: string,
    /** One amount for every code, or a list with the amount of each code */
    reward: number | number[],
    quantity: number,
    orderId: any,
    link: string,
  ) {
    console.log('[QR] generateMultipleQR called', {
      userId,
      quantity,
      orderId,
      link,
    });

    // Fire and forget
    (async () => {
      try {
        const batchSize = 1000;
        const orderIdStr = String(orderId);
        const totalBatches = Math.ceil(quantity / batchSize);

        console.log('[QR] Scheduling QR jobs', {
          quantity,
          batchSize,
          totalBatches,
        });

        // Set Redis counter (simple, lightweight)
        const counterKey = `jobs:qr:${userId}:${orderIdStr}:pending`;
        await this.redisService.setValue(counterKey, totalBatches);

        const jobs = new Array(totalBatches);
        let jobIndex = 0;

        // Prepare jobs (very lightweight)
        for (let i = 0; i < quantity; i += batchSize) {
          const size = Math.min(batchSize, quantity - i);

          jobs[jobIndex++] = {
            name: 'generate-qr-batch',
            data: {
              userId,
              link,
              batchSize: size,
              startIndex: i,
              ...(Array.isArray(reward)
                ? { amounts: reward.slice(i, i + size) }
                : { amount: reward }),
              orderId,
            },
            opts: {
              jobId: `qr-batch-${userId}-${orderIdStr}-${i}`,
              attempts: 3,
              removeOnComplete: true,
              backoff: { type: 'exponential', delay: 800 },
            },
          };
        }

        console.log(`[QR] Prepared ${jobs.length} jobs`);

        // Add jobs in bulk (cleaned, optimized)
        const addedJobs = await this.qrQueue.addBulk(jobs);

        const addedJobIds = new Set(
          addedJobs.map((j) => j?.opts?.jobId || j?.id).filter(Boolean),
        );

        // Retry any missing jobs (only those that truly failed)
        const missingJobs = jobs.filter((j) => !addedJobIds.has(j.opts.jobId));

        if (missingJobs.length > 0) {
          console.warn(
            `[QR] Retrying ${missingJobs.length} failed job inserts...`,
          );

          for (const job of missingJobs) {
            try {
              const retryId = `${job.opts.jobId}-retry-${Date.now()}`;
              await this.qrQueue.add(job.name, job.data, {
                ...job.opts,
                jobId: retryId,
              });
              console.log(`[QR] Retry success: ${retryId}`);
            } catch (err: any) {
              console.error(
                `[QR] Retry failed for ${job.opts.jobId}: ${err.message}`,
              );
            }
          }
        }

        console.log(
          `[QR] Final job add count: ${addedJobs.length}/${jobs.length}`,
        );
      } catch (err: any) {
        console.error(
          `[QR] ERROR in generateMultipleQR for order ${orderId}:`,
          err?.message ?? err,
        );
      }
    })();

    return {
      status: 'processing',
      message: `QR generation started.`,
    };
  }

  /**
   * Atomically marks an active, unused QR as used. Returns null if another
   * request already took it, so a QR can never be paid out twice.
   */
  async claimQr(qrID: string) {
    if (typeof qrID !== 'string' || !qrID) return null;
    return this.qrModel.findOneAndUpdate(
      { qrID, isActive: true, isUsed: false },
      { $set: { isUsed: true } },
      { new: true },
    );
  }

  async verifyQR(qrID: any) {
    // Only plain strings: blocks NoSQL operator injection like {"$ne": null}
    if (typeof qrID !== 'string' || !qrID) return null;
    try {
      const qrDetail = await this.qrModel.findOne({
        qrID,
        isActive: true,
        isUsed: false,
      });
      return qrDetail;
    } catch (err: any) {
      console.log('error in verifyQR', err);
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async handleTaskAfterQRGenerate(userId: string, orderId: string) {
    try {
      const order = await this.orderModel.findOneAndUpdate(
        { _id: new Types.ObjectId(orderId) },
        { $set: { processed: true } },
        { new: true },
      );

      const qrs = await this.qrModel.find({ order: order._id });

      const expected = order?.quantity ?? 0;
      const actual = qrs.length;
      if (expected !== 0 && expected !== actual) {
        console.warn(
          `[QR] MISMATCH for order ${orderId}: expected ${expected} QRs, found ${actual}`,
        );
      } else {
        console.log(
          `[QR] QR count verified for order ${orderId}: ${actual} / ${expected}`,
        );
      }

      const orderDetail = await this.orderModel.findById(order._id);
      const modifiedQR = qrs.map((qr) => ({
        name: qr.qrID,
        base64Image: qr.qrUrl,
        url: orderDetail?.baseUrl
          ? `${orderDetail.baseUrl}?token=${qr.qrID}`
          : '',
      }));

      const buffer = await this.excelService.generateExcelQRs(modifiedQR);
      // return await this.mailService.sendMail(
      //   process.env.QR_FINISHID_ALERT_EMAIL,
      //   'QRs',
      //   'Hi, Please find attached QRs',
      //   buffer,
      // );

      this.exportOrderQrsExcel(orderId, process.env.QR_FINISHID_ALERT_EMAIL);
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async exportOrderQrsExcel(
    orderId: string,
    recipientEmail: string,
  ): Promise<{ attachments: number; totalQrs: number }> {
    try {
      if (!orderId) {
        throw new CustomHttpException(
          'orderId is required',
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!recipientEmail) {
        throw new CustomHttpException(
          'Recipient email is required',
          HttpStatus.BAD_REQUEST,
        );
      }

      const order = await this.orderModel.findById(orderId);
      if (!order) {
        throw new CustomHttpException('Order not found', HttpStatus.NOT_FOUND);
      }

      const qrs = await this.qrModel.aggregate([
        {
          $match: { order: new Types.ObjectId(orderId) },
        },
        {
          $addFields: {
            serialIDNum: { $toInt: '$serialID' }, // convert string → number
          },
        },
        {
          $sort: { serialIDNum: 1 }, // sort numerically
        },
      ]);

      if (!qrs || qrs.length === 0) {
        throw new CustomHttpException(
          'No QRs found for this order',
          HttpStatus.NOT_FOUND,
        );
      }

      const rows = qrs.map((qr) => ({
        name: qr.qrID,
        base64Image: qr.qrUrl,
        url: `${order.baseUrl}?token=${qr.qrID}`,
        serialID: qr.serialID,
      }));

      // Split into up to 3 parts for large datasets (e.g., 10k QRs => 3 files)
      const maxParts = 3;
      const chunkSize = Math.ceil(rows.length / maxParts);

      const attachments = [];
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const buffer = await this.excelService.generateExcelQRs(chunk);
        attachments.push({
          filename: `qrs-${order.orderId}-part-${attachments.length + 1}.xlsx`,
          content: buffer,
          contentType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
      }

      const html = `
        <p>Hi,</p>
        <p>Please find attached the QR Excel files for order <strong>${order.orderId}</strong>.</p>
        <p>Total QRs: ${rows.length}</p>
        <p>Regards,<br/>Cash Token Team</p>
      `;

      await this.mailService.sendMail(
        recipientEmail,
        `QR Export - ${order.orderId}`,
        html,
        undefined,
        undefined,
        attachments,
      );

      return { attachments: attachments.length, totalQrs: rows.length };
    } catch (err: any) {
      throw new CustomHttpException(
        err?.message ?? String(err),
        err?.status ?? HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /** The next campaign code. Counted atomically, so no two are the same. */
  async getOrderId() {
    const [last] = await this.orderModel.aggregate([
      { $match: { orderId: /^BTPL-\d+$/ } },
      { $project: { number: { $toInt: { $substrCP: ['$orderId', 5, 9] } } } },
      { $sort: { number: -1 } },
      { $limit: 1 },
    ]);
    const counter = { id: 'campaignCode' };
    await this.counterModel.updateOne(
      counter,
      { $max: { seq: last?.number ?? 0 } },
      { upsert: true },
    );
    const { seq } = await this.counterModel.findOneAndUpdate(
      counter,
      { $inc: { seq: 1 } },
      { new: true },
    );
    return `BTPL-${String(seq).padStart(6, '0')}`;
  }

  async getOrderByID(id?: any) {
    try {
      return await this.orderModel.findById(id);
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async getOrdersBySuperAdmin(query: OrderQueryDTO) {
    try {
      const { limit, page } = query;
      const aggregatePipeline: any = [
        { $match: this.orderFilter(query) },
        {
          $project: {
            _id: 1,
            orderId: 1,
            baseAmount: 1,
            quantity: 1,
            gstCharges: 1,
            otherCharges: 1,
            qrCharge: 1,
            totalCharge: 1,
            totalAmount: 1,
            qrAmount: 1,
            createdAt: 1,
            isActive: 1,
            serialID: 1,
            processed: 1,
            productName: 1,
            productDescription: 1,
            bannerUrl: 1,
            logoUrl: 1,
            rewardType: { $ifNull: ['$rewardType', RewardType.FIXED] },
            rewardBudget: 1,
            rewardShares: 1,
          },
        },
        { $sort: this.orderSort(query) },
        {
          $facet: {
            metadata: [
              { $count: 'total' },
              {
                $addFields: {
                  page: +page,
                  maxPage: { $ceil: { $divide: ['$total', +limit] } },
                },
              },
            ],
            data: [{ $skip: (+page - 1) * +limit }, { $limit: +limit }],
            // Over every matching campaign, not only this page
            summary: [
              {
                $group: {
                  _id: null,
                  count: { $sum: 1 },
                  quantity: { $sum: '$quantity' },
                  qrAmount: { $sum: '$qrAmount' },
                  active: { $sum: { $cond: ['$isActive', 1, 0] } },
                  processed: { $sum: { $cond: ['$processed', 1, 0] } },
                },
              },
            ],
          },
        },
      ];
      return await this.orderModel.aggregate(aggregatePipeline);
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  /** One filter for the list and the export, so both return the same records. */
  private orderFilter(query: OrderQueryDTO) {
    const filter: any = {};
    if (query.search?.trim()) {
      const match = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [
        { orderId: match },
        { productName: match },
        { productDescription: match },
      ];
    }
    if (query.status) filter.isActive = query.status === 'active';
    if (query.rewardType) {
      filter.rewardType =
        query.rewardType === 'random' ? 'random' : { $ne: 'random' };
    }
    const createdAt = dayRange(query);
    if (createdAt) filter.createdAt = createdAt;
    return filter;
  }

  private orderSort({ sortBy, sortDir }: OrderQueryDTO): Record<string, 1 | -1> {
    const direction = sortDir === 'asc' ? 1 : -1;
    return { [sortBy ?? 'createdAt']: direction, _id: direction };
  }

  /** Every campaign the list would show for these filters, without paging. */
  async exportOrders(query: OrderQueryDTO) {
    return this.orderModel.aggregate([
      { $match: this.orderFilter(query) },
      { $sort: this.orderSort(query) },
      {
        $project: {
          _id: 0,
          orderId: 1,
          productName: 1,
          rewardType: { $ifNull: ['$rewardType', RewardType.FIXED] },
          baseAmount: 1,
          rewardBudget: 1,
          quantity: 1,
          qrAmount: 1,
          qrCharge: 1,
          gstCharges: 1,
          totalCharge: 1,
          isActive: 1,
          processed: 1,
          createdAt: 1,
        },
      },
    ]);
  }

  async getOrders(id: string, paginationDTO: PaginationDTO) {
    try {
      const { limit = 10, page = 1, search = '' } = paginationDTO as any;
      const aggregatePipeline: any = [
        {
          $match: {
            $and: [
              { user: new Types.ObjectId(id) },
              { orderId: { $regex: escapeRegex(search), $options: 'i' } },
            ],
          },
        },
        {
          $project: {
            _id: 1,
            orderId: 1,
            baseAmount: 1,
            quantity: 1,
            gstCharges: 1,
            otherCharges: 1,
            qrCharge: 1,
            totalAmount: 1,
            createdAt: 1,
            isActive: 1,
            productName: 1,
            productDescription: 1,
            bannerUrl: 1,
            logoUrl: 1,
          },
        },
        {
          $facet: {
            metadata: [
              { $count: 'total' },
              {
                $addFields: {
                  page: +page,
                  maxPage: { $ceil: { $divide: ['$total', +limit] } },
                },
              },
            ],
            data: [{ $skip: (+page - 1) * +limit }, { $limit: +limit }],
          },
        },
      ];
      return await this.orderModel.aggregate(aggregatePipeline);
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  /** Unscanned codes are worth money: only admins get whole IDs and images. */
  async getQRCodes(getQRCodes: GetQRCodes, isAdmin: boolean) {
    try {
      const { limit = 10, page = 1, search = '', orderId } = getQRCodes as any;
      const aggregatePipeline: any = [
        {
          $match: {
            $and: [
              { order: new Types.ObjectId(orderId) },
              // A partial search would let others guess an ID piece by piece
              isAdmin || !search
                ? { qrID: { $regex: escapeRegex(search), $options: 'i' } }
                : { qrID: String(search) },
            ],
          },
        },
        {
          $addFields: {
            serialNumber: { $toLong: '$serialID' },
            // Or $toInt if values < 2^31
          },
        },

        {
          $sort: {
            serialNumber: 1, // ascending numeric sort
          },
        },
        {
          $project: {
            _id: 1,
            ...(isAdmin ? { qrUrl: 1 } : {}),
            qrID: 1,
            amount: 1,
            isActive: 1,
            isUsed: 1,
            otherCharges: 1,
            totalAmount: 1,
            serialID: 1,
            createdAt: 1,
          },
        },
        {
          $facet: {
            metadata: [
              { $count: 'total' },
              {
                $addFields: {
                  page: +page,
                  maxPage: { $ceil: { $divide: ['$total', +limit] } },
                },
              },
            ],
            data: [{ $skip: (+page - 1) * +limit }, { $limit: +limit }],
          },
        },
      ];
      const [result] = await this.qrModel.aggregate(aggregatePipeline);
      if (!isAdmin) {
        result.data = result.data.map((qr: any) => ({
          ...qr,
          qrID: maskQrId(qr.qrID),
        }));
      }
      return [result];
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async disableQrCode(userId: string, qrID: string) {
    try {
      const qrDetail = await this.qrModel.findOneAndUpdate(
        { _id: new Types.ObjectId(qrID) },
        [{ $set: { isActive: { $not: '$isActive' } } }],
        { new: true },
      );
      console.log('qrDetail', qrDetail);
      return qrDetail;
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async updateQrStatusBySerialRange(
    userId: string,
    orderId: string,
    fromSerialID: number,
    toSerialID: number,
    isActive: boolean,
  ): Promise<{ matchedCount: number; modifiedCount: number }> {
    try {
      const order = await this.orderModel.findOne({
        _id: new Types.ObjectId(orderId),
      });
      console.log('order', order);
      console.log('fromSerialID', fromSerialID);
      console.log('toSerialID', toSerialID);
      console.log('isActive', isActive);
      if (!order) {
        throw new CustomHttpException(
          'Order not found or you do not have access to it',
          HttpStatus.NOT_FOUND,
        );
      }
      if (fromSerialID > toSerialID) {
        throw new CustomHttpException(
          'fromSerialID must be less than or equal to toSerialID',
          HttpStatus.BAD_REQUEST,
        );
      }
      const result = await this.qrModel.updateMany(
        {
          order: new Types.ObjectId(orderId),
          $expr: {
            $and: [
              { $gte: [{ $toInt: '$serialID' }, fromSerialID] },
              { $lte: [{ $toInt: '$serialID' }, toSerialID] },
            ],
          },
        },
        { $set: { isActive } },
      );
      return {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      };
    } catch (err: any) {
      console.log('error', err);
      throw new CustomHttpException(
        err?.statusCode ?? err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async setOrderQrsActiveStatus(
    userId: string,
    orderId: string,
    isActive: boolean,
  ): Promise<{ matchedCount: number; modifiedCount: number }> {
    try {
      const order = await this.orderModel.findOne({
        _id: new Types.ObjectId(orderId),
      });
      if (!order) {
        throw new CustomHttpException(
          'Order not found',
          HttpStatus.NOT_FOUND,
        );
      }
      const result = await this.qrModel.updateMany(
        { order: new Types.ObjectId(orderId) },
        { $set: { isActive } },
      );
      return {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      };
    } catch (err: any) {
      throw new CustomHttpException(
        err?.statusCode ?? err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async usedQrCode(qrID: string) {
    try {
      const qrDetail = await this.qrModel.findOneAndUpdate(
        { qrID },
        { $set: { isUsed: true } },
        { new: true },
      );
      return qrDetail;
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async unUseQrCode(qrID: string) {
    try {
      const qrDetail = await this.qrModel.findOneAndUpdate(
        { qrID },
        { $set: { isUsed: false } },
        { new: true },
      );
      return qrDetail;
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async disableQrsOrder(userId: string, orderId: string) {
    try {
      const qrDetail = await this.orderModel.findOneAndUpdate(
        { _id: new Types.ObjectId(orderId) },
        [{ $set: { isActive: { $not: '$isActive' } } }],
        { new: true },
      );
      return qrDetail;
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async updateBaseAmount(orderId: string, payload: UpdateBaseAmountDTO) {
    const order = await this.orderModel.findById(toObjectId(orderId, 'orderId'));
    if (!order) {
      throw new CustomHttpException('Order not found', HttpStatus.NOT_FOUND);
    }

    const update: Record<string, unknown> = {};
    if (
      payload.baseAmount !== undefined &&
      order.rewardType !== RewardType.RANDOM
    ) {
      update.baseAmount = payload.baseAmount;
    }
    for (const kind of ['banner', 'logo'] as const) {
      const field = `${kind}Url` as const;
      const url = payload[field];
      // Older images stay valid as long as they are not replaced
      if (url === undefined || url === order[field]) continue;
      if (!isUploadedImage(kind, url)) {
        throw new CustomHttpException(`Upload the ${kind} again`);
      }
      update[field] = url;
    }

    return this.orderModel.findByIdAndUpdate(
      order._id,
      { $set: update },
      { new: true },
    );
  }

  async getOrdersCount() {
    try {
      return await this.orderModel.countDocuments();
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  /**
   * QR counts and values, read in one pass so they always agree.
   *
   * Every QR is in exactly one state:
   *   total = scanned + held + disabled + available
   * activeQRs / inactiveQRs are a separate split: whether the code and its
   * campaign are both on, scanned or not. Reports counts in the same way.
   * See METRICS.md for the definitions.
   */
  async getQRStatistics() {
    try {
      const [orders, activeOrders] = await Promise.all([
        this.orderModel.distinct('_id'),
        this.orderModel.distinct('_id', { isActive: { $ne: false } }),
      ]);
      const [[row], unlinkedQRs] = await Promise.all([
        this.qrModel.aggregate([
          { $match: { order: { $in: orders } } },
          qrStateFields(activeOrders),
          { $group: { _id: null, ...QR_STATE_TOTALS } },
        ]),
        this.qrModel.countDocuments({ order: { $nin: orders } }),
      ]);

      const {
        totalQRs = 0,
        inactiveQRs = 0,
        scannedQRs = 0,
        disabledQRs = 0,
        heldQRs = 0,
        expiredQRs = 0,
        totalAmount = 0,
        scannedAmount = 0,
        disabledAmount = 0,
      } = row ?? {};

      return {
        totalQRs,
        activeQRs: totalQRs - inactiveQRs,
        inactiveQRs,
        scannedQRs,
        unscannedQRs: totalQRs - scannedQRs,
        disabledQRs,
        heldQRs,
        // Same thing as heldQRs; kept for existing API clients
        inProgressQRs: heldQRs,
        // Holds that lapsed: these codes are available again
        expiredQRs,
        availableQRs: totalQRs - scannedQRs - disabledQRs - heldQRs,
        totalAmount,
        scannedAmount,
        unscannedAmount: totalAmount - scannedAmount,
        // The unscanned value in two parts: can still be paid, and switched off
        payableAmount: totalAmount - scannedAmount - disabledAmount,
        disabledAmount,
        // Codes whose campaign no longer exists: in no figure above
        unlinkedQRs,
        utilizationRate:
          totalQRs > 0 ? ((scannedQRs / totalQRs) * 100).toFixed(2) : '0.00',
      };
    } catch (err: any) {
      throw new CustomHttpException(
        err?.message ?? String(err),
        err?.status ?? 500,
      );
    }
  }

  async getFinancialStatistics() {
    try {
      const financialData = await this.financeModel.aggregate([
        {
          $group: {
            _id: null,
            totalQrs: { $sum: '$totalQrs' },
            totalQrsAmount: { $sum: '$totalQrsAmount' },
            totalTransactionCharges: { $sum: '$totalTransactionCharges' },
            totalScannedQrs: { $sum: '$totalScannedQrs' },
            totalScannedQrsAmount: { $sum: '$totalScannedQrsAmount' },
            totalUnScannedQrs: { $sum: '$totalUnScannedQrs' },
            totalUnScannedQrsAmount: { $sum: '$totalUnScannedQrsAmount' },
            totalBaseAmount: { $sum: '$baseAmount' },
          },
        },
      ]);

      const data = financialData[0] || {
        totalQrs: 0,
        totalQrsAmount: 0,
        totalTransactionCharges: 0,
        totalScannedQrs: 0,
        totalScannedQrsAmount: 0,
        totalUnScannedQrs: 0,
        totalUnScannedQrsAmount: 0,
        totalBaseAmount: 0,
      };

      const scannedPercentage =
        data.totalQrs > 0
          ? ((data.totalScannedQrs / data.totalQrs) * 100).toFixed(2)
          : '0';
      const unscannedPercentage =
        data.totalQrs > 0
          ? ((data.totalUnScannedQrs / data.totalQrs) * 100).toFixed(2)
          : '0';

      return {
        totalQrs: data.totalQrs,
        totalQrsAmount: data.totalQrsAmount,
        totalTransactionCharges: data.totalTransactionCharges,
        scannedQrs: data.totalScannedQrs,
        scannedQrsAmount: data.totalScannedQrsAmount,
        scannedPercentage: `${scannedPercentage}%`,
        unscannedQrs: data.totalUnScannedQrs,
        unscannedQrsAmount: data.totalUnScannedQrsAmount,
        unscannedPercentage: `${unscannedPercentage}%`,
        totalBaseAmount: data.totalBaseAmount,
        averageQRValue:
          data.totalQrs > 0
            ? (data.totalQrsAmount / data.totalQrs).toFixed(2)
            : '0',
        averageScannedValue:
          data.totalScannedQrs > 0
            ? (data.totalScannedQrsAmount / data.totalScannedQrs).toFixed(2)
            : '0',
        averageUnscannedValue:
          data.totalUnScannedQrs > 0
            ? (data.totalUnScannedQrsAmount / data.totalUnScannedQrs).toFixed(2)
            : '0',
        totalRevenue: data.totalScannedQrsAmount,
        pendingRevenue: data.totalUnScannedQrsAmount,
        revenueEfficiency:
          data.totalQrsAmount > 0
            ? (
                (data.totalScannedQrsAmount / data.totalQrsAmount) *
                100
              ).toFixed(2)
            : '0',
      };
    } catch (err: any) {
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async createFinance({
    orderId,
    totalQrs,
    totalQrsAmount,
    totalTransactionCharges,
    totalScannedQrs,
    totalScannedQrsAmount,
    totalUnScannedQrs,
    baseAmount,
    totalUnScannedQrsAmount,
  }: {
    orderId: any;
    totalQrs: number;
    totalQrsAmount: number;
    totalTransactionCharges: number;
    totalScannedQrs: number;
    totalScannedQrsAmount: number;
    totalUnScannedQrs: number;
    baseAmount: number;
    totalUnScannedQrsAmount: number;
  }) {
    try {
      const financeDetail = await this.financeModel.create({
        financeID: generateUUID(),
        totalQrs,
        totalQrsAmount,
        totalTransactionCharges,
        totalScannedQrs,
        totalScannedQrsAmount,
        totalUnScannedQrs,
        baseAmount,
        totalUnScannedQrsAmount,
        order: new Types.ObjectId(orderId),
      });
      return financeDetail;
    } catch (err: any) {
      console.log('error', err);
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async updateFinance({
    orderId,
    amount,
    quantity,
    transactionCharge,
  }: {
    orderId: any;
    amount: number;
    quantity: number;
    transactionCharge: number;
  }) {
    try {
      const financeDetail = await this.financeModel.findOneAndUpdate(
        { order: new Types.ObjectId(orderId) },
        {
          $inc: {
            totalUnScannedQrs: -quantity,
            totalUnScannedQrsAmount: -amount,
            totalTransactionCharges: +transactionCharge,
            totalScannedQrs: quantity,
            totalScannedQrsAmount: amount,
          },
        },
        { new: true },
      );
      return financeDetail;
    } catch (err: any) {
      console.log('error', err);
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }

  async revertFinance({
    orderId,
    amount,
    quantity,
    transactionCharge,
  }: {
    orderId: any;
    amount: number;
    quantity: number;
    transactionCharge: number;
  }) {
    try {
      const financeDetail = await this.financeModel.findOneAndUpdate(
        { order: new Types.ObjectId(orderId) },
        {
          $inc: {
            totalUnScannedQrs: +quantity,
            totalUnScannedQrsAmount: +amount,
            totalTransactionCharges: -transactionCharge,
            totalScannedQrs: -quantity,
            totalScannedQrsAmount: -amount,
          },
        },
        { new: true },
      );
      return financeDetail;
    } catch (err: any) {
      console.log('error', err);
      throw new CustomHttpException(
        err?.status ?? 500,
        err?.message ?? String(err),
      );
    }
  }
}
