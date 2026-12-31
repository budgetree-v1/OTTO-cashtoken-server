import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectModel } from '@nestjs/mongoose';
import { Queue } from 'bullmq';
import * as QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { Model } from 'mongoose';
import { QR_MODEL, QRDocument } from '../../modules/qrs/entity/qr.entity';
import { RedisService } from '../redis/redis.service';
import { QrsService } from 'src/modules/qrs/qrs.service';
import { redisConnectionOptions } from '../redis/redis.config';
import { COUNTER_MODEL, CounterDocument } from './entity/counter.entity';

@Injectable()
export class QRProcessor implements OnModuleInit {
  private readonly logger = new Logger(QRProcessor.name);

  constructor(
    @InjectQueue('qr-code') private readonly qrQueue: Queue,
    @InjectModel(QR_MODEL) private readonly qrModel: Model<QRDocument>,
    private readonly redisService: RedisService,
    private readonly qrsService: QrsService,
    @InjectModel(COUNTER_MODEL)
    private counterModel: Model<CounterDocument>,
  ) {}

  onModuleInit() {
    const worker = new Worker(
      'qr-code',
      async (job: Job) => await this.handleJob(job),
      {
        connection: redisConnectionOptions(),
        concurrency: 200, // Process up to 5 jobs simultaneously
        limiter: undefined,
      },
    );

    worker.on('active', (job) => {
      this.logger.log(`🔄 Job ${job.id} (${job.opts?.jobId}) is now active`);
    });

    worker.on('completed', async (job) => {
      const userId = job.data?.userId;
      const orderId = job.data?.orderId;
      const startIndex = job.data?.startIndex;
      const batchSize = job.data?.batchSize;

      if (!userId || !orderId) {
        this.logger.warn(
          `⚠️ Job ${job.id} completed but missing userId or orderId in data`,
        );
        return;
      }

      // Convert orderId to string for the counter key
      const orderIdStr = orderId?.toString
        ? orderId.toString()
        : String(orderId);
      const counterKey = `jobs:qr:${userId}:${orderIdStr}:pending`;

      // Get current counter value before decrementing
      const currentCount = await this.redisService.getValue(counterKey);
      this.logger.log(
        `✅ Job ${job.id} (${job.opts?.jobId}) completed. StartIndex=${startIndex}, BatchSize=${batchSize}. Current counter: ${currentCount}`,
      );

      const remaining = await this.redisService.decrement(counterKey);

      this.logger.log(
        `📊 Job ${job.id} completed. Remaining batches for user ${userId}, order ${orderIdStr}: ${remaining}`,
      );

      if (remaining === 0) {
        this.logger.log(
          `✅ All batches complete for user ${userId}, order ${orderIdStr}`,
        );
        await this.qrsService.handleTaskAfterQRGenerate(userId, orderId);
      } else if (remaining < 0) {
        this.logger.error(
          `⚠️ WARNING: Counter went negative (${remaining}) for user ${userId}, order ${orderIdStr}. This indicates a counter mismatch!`,
        );
      }
    });

    worker.on('failed', async (job, err) => {
      const userId = job.data?.userId;
      const orderId = job.data?.orderId;
      const startIndex = job.data?.startIndex;
      const batchSize = job.data?.batchSize;

      this.logger.error(
        `❌ Job ${job?.id} (${job?.opts?.jobId}) FAILED: ${err.message}`,
      );
      this.logger.error(
        `   UserId: ${userId}, OrderId: ${orderId}, StartIndex: ${startIndex}, BatchSize: ${batchSize}`,
      );
      this.logger.error(`   Stack: ${err.stack}`);

      // Don't decrement counter for failed jobs - they will retry
      // The counter should only decrement on successful completion
      this.logger.log(
        `   Note: Counter NOT decremented for failed job. It will retry or remain pending.`,
      );
    });
  }

  private async handleJob(job: Job): Promise<void> {
    if (job.name !== 'generate-qr-batch') {
      this.logger.warn(`Ignoring unknown job type: ${job.name}`);
      return;
    }

    const {
      userId,
      link,
      batchSize,
      amount,
      amounts,
      expireAT,
      startIndex,
      orderId,
    } = job.data;
    this.logger.log(
      `▶️ Starting job ${job.id} (${job.opts?.jobId}) for user ${userId} with batchSize=${batchSize}, startIndex=${startIndex}, orderId=${orderId}`,
    );
    if (!userId || !link || !batchSize) {
      const errorMsg = `Missing required job data: userId=${userId}, link=${!!link}, batchSize=${batchSize}`;
      this.logger.error(errorMsg);
      throw new Error(errorMsg);
    }

    // Kept with the job: a retry then only adds the codes that are missing,
    // so a campaign never gets more codes or rewards than planned.
    let qrIDs: string[] = job.data.qrIDs;
    let stored = new Set<string>();
    if (qrIDs) {
      stored = new Set(
        await this.qrModel.distinct('qrID', { qrID: { $in: qrIDs } }),
      );
    } else {
      qrIDs = Array.from({ length: batchSize }, () => uuidv4());
      await job.updateData({ ...job.data, qrIDs });
    }

    const documents = [];

    for (let i = 0; i < batchSize; i++) {
      const uniqueId = qrIDs[i];
      if (stored.has(uniqueId)) continue;
      const uniqueURL = `${link}?token=${uniqueId}`;
      const qrCodeDataUrl = await QRCode.toDataURL(uniqueURL);

      const serialID = await this.getNextSerial();

      documents.push({
        qrID: uniqueId,
        amount: amounts ? amounts[i] : amount,
        expireAT,
        order: job.data.orderId,
        qrUrl: qrCodeDataUrl,
        serialID,
      });
    }

    if (documents.length > 0) {
      try {
        const insertedDocs = await this.qrModel.insertMany(documents, {
          ordered: false,
        });

        const requested = documents.length;
        const inserted = insertedDocs.length;

        if (inserted !== requested) {
          this.logger.warn(
            `⚠️ Job ${job.id}: requested ${requested} QRs, actually inserted ${inserted}`,
          );
        } else {
          this.logger.log(
            `📥 Job ${job.id}: successfully inserted ${inserted} / ${requested} QRs for user ${userId}`,
          );
        }
      } catch (err) {
        this.logger.error(
          `❌ insertMany failed in job ${job.id}: ${err.message}\nStack: ${err.stack}`,
        );
        throw err;
      }
    } else {
      this.logger.warn(`⚠️ Job ${job.id}: no documents generated to insert`);
    }
  }

  private async getNextSerial(): Promise<string> {
    const counter = await this.counterModel
      .findOneAndUpdate(
        { id: 'qrSerial' },

        // Use $inc only; setOnInsert must NOT touch seq
        {
          $inc: { seq: 1 },
          $setOnInsert: { id: 'qrSerial' }, // only create doc, not seq
        },

        {
          new: true,
          upsert: true,
        },
      )
      .lean();

    return counter.seq.toString().padStart(12, '0');
  }
}
