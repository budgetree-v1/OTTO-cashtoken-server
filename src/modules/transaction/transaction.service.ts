import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CustomHttpException } from 'src/core/exceptions';
import {
  TRANSACTION_MODEL,
  TransactionDocument,
} from './entity/transaction.entity';
import { Model, Types } from 'mongoose';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { GetTransactionsByUserDto } from './dto/get-transactions-by-user.dto';
import {
  FAILED_STATUSES,
  PAID_STATUSES,
  PayoutStatus,
} from './enum/transaction.enum';
import {
  escapeRegex,
  INDIAN_MOBILE_REGEX,
  maskBanking,
  maskMobile,
  maskQrId,
  mobileRegex,
  normalizeIndianMobile,
} from 'src/core/security/security.utils';
import { dayRange } from 'src/common/dto/date-range.dto';
import { sortBy } from 'src/utils/sort';
import { campaignOptions, linkCampaigns } from '../qrs/campaign-link';
import { ORDER_MODEL, OrderDocument } from '../qrs/entity/order.entity';
import { QR_MODEL, QRDocument } from '../qrs/entity/qr.entity';
import {
  cityOf,
  cityOptions,
  hasLocation,
  UNKNOWN_LOCATION,
} from '../stastics/constants/indian-city-boundaries';
import { TransactionQueryDTO } from './dto/transaction-query.dto';

/** Everything the list and the export need, and nothing else. */
const LIST_FIELDS = {
  transactionID: 1,
  qrID: 1,
  name: 1,
  email: 1,
  phone: 1,
  mode: 1,
  amount: 1,
  transactionCharge: 1,
  vpa: 1,
  beneName: 1,
  beneAcc: 1,
  beneIfsc: 1,
  remarks: 1,
  beforeWalletBalance: 1,
  afterWalletBalance: 1,
  lattitude: 1,
  longitude: 1,
  payoutStatus: 1,
  failureReason: 1,
  createdAt: 1,
};

const STATUS_GROUPS: Record<string, string[]> = {
  paid: PAID_STATUSES,
  pending: [PayoutStatus.PENDING],
  failed: FAILED_STATUSES,
};

/** The provider's words, without any account, card or UPI number in them. */
const safeReason = (reason?: string) =>
  reason
    ?.replace(/[\w.-]+@[\w.-]+/g, '***')
    .replace(/\d{5,}/g, '***')
    .trim()
    .slice(0, 200) || undefined;

/** What became of the QR code of a failed payout. */
const RESOLUTION = {
  paid: 'Paid on another attempt',
  pending: 'Another attempt is in progress',
  open: 'Not paid yet: the customer can scan the code again',
};

/** A transaction as the portal may show it. Lists every field that is sent. */
function toPortalRow(row: any, isAdmin: boolean) {
  return {
    _id: row._id,
    transactionID: row.transactionID,
    campaignCode: row.link.code,
    campaignName: row.link.product,
    qrID: isAdmin ? row.qrID : maskQrId(row.qrID),
    qr: { serialID: row.link.serialID },
    name: row.name,
    email: row.email,
    phone: maskMobile(normalizeIndianMobile(row.phone)),
    mode: row.mode,
    amount: row.amount,
    transactionCharge: row.transactionCharge,
    vpa: maskBanking(row.vpa),
    beneName: maskBanking(row.beneName),
    beneAcc: maskBanking(row.beneAcc),
    beneIfsc: maskBanking(row.beneIfsc),
    remarks: row.remarks,
    beforeWalletBalance: row.beforeWalletBalance,
    afterWalletBalance: row.afterWalletBalance,
    city: row.city,
    ...(isAdmin && hasLocation(row.lattitude, row.longitude)
      ? { lattitude: row.lattitude, longitude: row.longitude }
      : {}),
    payoutStatus: row.payoutStatus,
    failureReason: row.failureReason ?? null,
    resolution: row.resolution,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class TransactionService {
  constructor(
    @InjectModel(TRANSACTION_MODEL)
    private transactionModel: Model<TransactionDocument>,
    @InjectModel(QR_MODEL) private readonly qrModel: Model<QRDocument>,
    @InjectModel(ORDER_MODEL)
    private readonly orderModel: Model<OrderDocument>,
  ) {}

  private phoneSearch(search: string, isAdmin: boolean): any[] {
    const mobile = normalizeIndianMobile(search);
    return [
      ...(INDIAN_MOBILE_REGEX.test(mobile)
        ? [{ phone: mobileRegex(mobile) }]
        : []),
      ...(isAdmin
        ? [{ phone: { $regex: escapeRegex(search), $options: 'i' } }]
        : []),
    ];
  }

  /** The filters Mongo can apply. City and campaign are not on the record. */
  private listFilter(query: Partial<TransactionQueryDTO>) {
    const filter: any = {};
    if (query.qrID) filter.qrID = query.qrID;
    if (query.status) filter.payoutStatus = { $in: STATUS_GROUPS[query.status] };
    if (query.mode) {
      filter.mode = { $regex: `^${escapeRegex(query.mode)}$`, $options: 'i' };
    }
    const createdAt = dayRange(query);
    if (createdAt) filter.createdAt = createdAt;
    return filter;
  }

  /** Matching transactions, newest first, with their city and campaign. */
  private async loadRows(filter: any): Promise<any[]> {
    const rows = await this.transactionModel.aggregate([
      { $match: filter },
      { $sort: { createdAt: -1, _id: -1 } },
      { $project: LIST_FIELDS },
    ]);
    const linkOf = await linkCampaigns(
      this.qrModel,
      this.orderModel,
      rows.map((row) => row.qrID),
    );
    const resolutionOf = await this.resolutions(rows);
    return rows.map((row) => ({
      ...row,
      link: linkOf(row.qrID),
      city: cityOf(row.lattitude, row.longitude),
      resolution: resolutionOf(row),
    }));
  }

  /** Failed payouts, by what happened to the same QR code since. */
  private async resolutions(rows: any[]) {
    const isFailed = (row: any) => FAILED_STATUSES.includes(row.payoutStatus);
    const codes = [...new Set(rows.filter(isFailed).map((row) => row.qrID))];
    const others: any[] = codes.length
      ? await this.transactionModel.aggregate([
          {
            $match: {
              qrID: { $in: codes },
              payoutStatus: { $in: [...PAID_STATUSES, PayoutStatus.PENDING] },
            },
          },
          { $project: { qrID: 1, payoutStatus: 1 } },
        ])
      : [];
    const has = (statuses: string[]) =>
      new Set(
        others
          .filter((row) => statuses.includes(row.payoutStatus))
          .map((row) => row.qrID),
      );
    const paid = has(PAID_STATUSES);
    const pending = has([PayoutStatus.PENDING]);
    return (row: any): string | null => {
      if (!isFailed(row)) return null;
      if (paid.has(row.qrID)) return RESOLUTION.paid;
      return pending.has(row.qrID) ? RESOLUTION.pending : RESOLUTION.open;
    };
  }

  /** The list and the export both go through here: same filters, same rows. */
  private select(rows: any[], query: Partial<TransactionQueryDTO>, isAdmin: boolean) {
    const { city, campaign } = query;
    const matching = rows.filter(
      (row) =>
        (!city || row.city === city) &&
        (!campaign || row.link.campaignId === campaign) &&
        this.matchesSearch(row, query.search, isAdmin),
    );
    const { sortBy: field = 'createdAt', sortDir = 'desc' } = query;
    return sortBy(
      matching,
      (row) => {
        if (field === 'campaignCode') return row.link.code;
        if (field === 'status') return row.payoutStatus;
        // Last, whichever way it is sorted
        if (field === 'city' && row.city === UNKNOWN_LOCATION) return null;
        return row[field];
      },
      sortDir,
    );
  }

  private matchesSearch(row: any, search: string | undefined, isAdmin: boolean) {
    const text = search?.trim().toLowerCase();
    if (!text) return true;
    const phone = normalizeIndianMobile(row.phone);
    return (
      [
        row.name,
        row.email,
        row.transactionID,
        row.city,
        row.link.code,
        row.link.product,
        row.link.serialID,
      ].some((value) => value?.toLowerCase().includes(text)) ||
      (!!phone && phone === normalizeIndianMobile(text)) ||
      // Partial matches would let a non-admin guess a masked value
      (isAdmin
        ? phone.includes(text) || row.qrID.toLowerCase().includes(text)
        : row.qrID === search.trim())
    );
  }

  private toPage(rows: any[], { page, limit }: PaginationDTO, isAdmin: boolean) {
    return {
      metadata: [
        {
          total: rows.length,
          page: +page,
          maxPage: Math.max(1, Math.ceil(rows.length / +limit)),
        },
      ],
      data: rows
        .slice((+page - 1) * +limit, +page * +limit)
        .map((row) => toPortalRow(row, isAdmin)),
    };
  }

  async getTransactions(query: TransactionQueryDTO, isAdmin: boolean) {
    const loaded = await this.loadRows(this.listFilter(query));
    const rows = this.select(loaded, query, isAdmin);
    const count = (statuses: string[]) =>
      rows.filter((row) => statuses.includes(row.payoutStatus)).length;
    return [
      {
        ...this.toPage(rows, query, isAdmin),
        // Over every matching transaction, not only the rows sent
        summary: {
          total: rows.length,
          amount: Math.round(rows.reduce((sum, row) => sum + (row.amount || 0), 0) * 100) / 100,
          paid: count(PAID_STATUSES),
          pending: count([PayoutStatus.PENDING]),
          failed: count(FAILED_STATUSES),
        },
        options: {
          cities: cityOptions(loaded.map((row) => row.city)),
          campaigns: campaignOptions(loaded.map((row) => row.link)),
        },
      },
    ];
  }

  /**
   * Every transaction the admin's list would show, without paging. Only these
   * fields leave the server: no beneficiary, bank, UPI or coordinates.
   */
  async exportTransactions(query: Partial<TransactionQueryDTO>) {
    const rows = await this.loadRows(this.listFilter(query));
    return this.select(rows, query, true).map((row) => ({
      transactionID: row.transactionID,
      campaignCode: row.link.code,
      qrID: row.qrID,
      serialID: row.link.serialID,
      name: row.name,
      email: row.email,
      phone: normalizeIndianMobile(row.phone),
      city: row.city,
      mode: row.mode,
      amount: row.amount,
      remarks: row.remarks,
      beforeWalletBalance: row.beforeWalletBalance,
      afterWalletBalance: row.afterWalletBalance,
      status: row.payoutStatus,
      failureReason: row.failureReason ?? null,
      resolution: row.resolution,
      createdAt: row.createdAt,
    }));
  }

  /** Admins only: see the controller. */
  async getTransactionsByUser(dto: GetTransactionsByUserDto) {
    try {
      const name = dto.name?.trim();
      const email = dto.email?.trim();
      const phone = dto.phone?.trim();

      if (!name && !email && !phone) {
        throw new CustomHttpException(
          'Provide at least one of name, email, or phone',
          400,
        );
      }

      const contains = (value: string) => ({
        $regex: escapeRegex(value),
        $options: 'i',
      });
      const $or: any[] = [];
      if (name) $or.push({ name: contains(name) });
      if (email) $or.push({ email: contains(email) });
      if (phone) $or.push(...this.phoneSearch(phone, true));

      return [this.toPage(await this.loadRows({ $or }), dto, true)];
    } catch (error) {
      if (error instanceof CustomHttpException) throw error;
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async createTransaction({
    transactionID,
    amount,
    name,
    email,
    phone,
    remarks,
    lattitude,
    longitude,
    beneAcc,
    beneIfsc,
    beneName,
    vpa,
    mode,
    qrID,
    transactionCharge,
    beforeWalletBalance,
    afterWalletBalance,
    userSelfie,
    payoutId,
    provider,
  }: any) {
    try {
      return await this.transactionModel.create({
        transactionID,
        amount,
        name,
        email,
        phone,
        remarks,
        lattitude,
        longitude,
        beneAcc,
        beneIfsc,
        beneName,
        vpa,
        mode,
        qrID,
        payoutStatus: PayoutStatus.PENDING,
        transactionCharge,
        beforeWalletBalance:Number(beforeWalletBalance),
        afterWalletBalance:Number(afterWalletBalance),
        userSelfie,
        payoutId,
        provider,
      });
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async updateTransaction(transfer_id: any, status: string) {
    try {
     
      const result = await this.transactionModel.updateOne(
        { transactionID: transfer_id },
        {
          $set: {
            payoutStatus: status,
          },
        },
        // No upsert: an unknown transfer_id must never create a transaction.
      );
     
      return result;
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
  /**
   * Moves a transaction out of PENDING exactly once. Returns the updated
   * document, or null if it was already settled (so refunds can't run twice).
   */
  async settlePendingTransaction(
    transactionID: string,
    status: PayoutStatus,
    failureReason?: string,
  ) {
    const reason = safeReason(failureReason);
    return this.transactionModel.findOneAndUpdate(
      { transactionID, payoutStatus: PayoutStatus.PENDING },
      {
        $set: {
          payoutStatus: status,
          ...(reason ? { failureReason: reason } : {}),
        },
      },
      { new: true },
    );
  }

  async findTransactionByTransactionID(transactionID: any) {
    if (typeof transactionID !== 'string') return null;
    try {
      return await this.transactionModel.findOne({ transactionID });
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async getTransactionsCount() {
    try {
      return await this.transactionModel.find().countDocuments();
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  /** All-time payout attempts and amounts, split by outcome. */
  async getTransactionBreakdown() {
    const rows: { _id: string; count: number; amount: number }[] =
      await this.transactionModel.aggregate([
        {
          $group: {
            _id: '$payoutStatus',
            count: { $sum: 1 },
            amount: { $sum: '$amount' },
          },
        },
      ]);
    const pick = (statuses: string[]) => {
      const matched = rows.filter((r) => statuses.includes(r._id));
      return {
        count: matched.reduce((sum, r) => sum + r.count, 0),
        amount: matched.reduce((sum, r) => sum + r.amount, 0),
      };
    };
    return {
      total: rows.reduce((sum, r) => sum + r.count, 0),
      paid: pick(PAID_STATUSES),
      pending: pick([PayoutStatus.PENDING]),
      failed: pick(FAILED_STATUSES),
    };
  }

  async getMonthlyTransactions() {
    try {
      const now = new Date();
      const currentMonth = now.getMonth() + 1; // getMonth() returns 0–11
      const currentYear = now.getFullYear();

      const result = await this.transactionModel.aggregate([
        {
          $addFields: {
            month: { $month: '$createdAt' },
            year: { $year: '$createdAt' },
          },
        },
        {
          $match: {
            month: currentMonth,
            year: currentYear,
          },
        },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$amount' },
            transactionCount: { $sum: 1 },
          },
        },
        {
          $project: {
            // _id: 0,
            totalAmount: 1,
            // transactionCount: 1,
            // month: currentMonth,
            // year: currentYear,
          },
        },
      ]);
      return result[0] || { totalAmount: 0, transactionCount: 0 };
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async getPendingTransactions() {
    try {
      return await this.transactionModel.find({
        payoutStatus: PayoutStatus.PENDING,
      });
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
}
