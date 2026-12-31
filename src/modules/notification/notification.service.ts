import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ORDER_MODEL, OrderDocument } from '../qrs/entity/order.entity';
import {
  TRANSACTION_MODEL,
  TransactionDocument,
} from '../transaction/entity/transaction.entity';
import {
  FAILED_STATUSES,
  PAID_STATUSES,
} from '../transaction/enum/transaction.enum';
import {
  NOTIFICATION_READ_MODEL,
  NotificationReadDocument,
} from './notification-read.entity';

const WINDOW_DAYS = 30;
const MAX_ITEMS = 20;

export interface NotificationItem {
  id: string;
  type: 'payout_paid' | 'payout_failed' | 'campaign_created';
  title: string;
  message: string;
  createdAt: Date;
  read: boolean;
}

/**
 * Notifications are derived from existing records (settled payouts and new
 * campaigns), so they can't get out of step with them. Only the time each user
 * last read them is stored.
 */
@Injectable()
export class NotificationService {
  constructor(
    @InjectModel(TRANSACTION_MODEL)
    private transactionModel: Model<TransactionDocument>,
    @InjectModel(ORDER_MODEL) private orderModel: Model<OrderDocument>,
    @InjectModel(NOTIFICATION_READ_MODEL)
    private readModel: Model<NotificationReadDocument>,
  ) {}

  async list(userKey: string) {
    // The client sends asOf back when marking as read, so anything that
    // happens after this moment stays unread.
    const asOf = new Date();
    const windowStart = new Date(asOf);
    windowStart.setDate(windowStart.getDate() - WINDOW_DAYS);

    const marker = await this.readModel.findOne({ userKey });
    const readAt = marker?.readAt ?? new Date(0);
    const unreadFrom = readAt > windowStart ? readAt : windowStart;

    // A payout is news when it settles (updatedAt), not when it starts.
    const payouts = (from: Date) => ({
      payoutStatus: { $in: [...PAID_STATUSES, ...FAILED_STATUSES] },
      updatedAt: { $gt: from, $lte: asOf },
    });
    const campaigns = (from: Date) => ({
      createdAt: { $gt: from, $lte: asOf },
    });

    const [transactions, orders, unreadPayouts, unreadCampaigns] =
      await Promise.all([
        this.transactionModel
          .find(payouts(windowStart) as any)
          .sort({ updatedAt: -1 })
          .limit(MAX_ITEMS)
          .select('transactionID amount payoutStatus updatedAt')
          .lean(),
        this.orderModel
          .find(campaigns(windowStart) as any)
          .sort({ createdAt: -1 })
          .limit(MAX_ITEMS)
          .select('orderId productName quantity createdAt')
          .lean(),
        this.transactionModel.countDocuments(payouts(unreadFrom) as any),
        this.orderModel.countDocuments(campaigns(unreadFrom) as any),
      ]);

    const items: NotificationItem[] = [
      ...transactions.map((t: any) => {
        const paid = PAID_STATUSES.includes(t.payoutStatus);
        return {
          id: `payout-${t._id}`,
          type: paid ? ('payout_paid' as const) : ('payout_failed' as const),
          title: paid ? 'Payout completed' : 'Payout failed',
          message: paid
            ? `₹${t.amount} was paid out (${t.transactionID}).`
            : `₹${t.amount} could not be paid and was refunded to the wallet (${t.transactionID}).`,
          createdAt: t.updatedAt,
          read: t.updatedAt <= readAt,
        };
      }),
      ...orders.map((o: any) => ({
        id: `campaign-${o._id}`,
        type: 'campaign_created' as const,
        title: 'Campaign created',
        message: `${o.productName || o.orderId}: ${o.quantity} QR codes.`,
        createdAt: o.createdAt,
        read: o.createdAt <= readAt,
      })),
    ]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, MAX_ITEMS);

    return { items, unreadCount: unreadPayouts + unreadCampaigns, asOf };
  }

  async markRead(userKey: string, readAt: Date) {
    const now = new Date();
    // $max: a late request can never turn read notifications unread again
    await this.readModel.updateOne(
      { userKey },
      { $max: { readAt: readAt > now ? now : readAt } },
      { upsert: true },
    );
  }
}
