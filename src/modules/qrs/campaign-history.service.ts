import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CustomHttpException } from 'src/core/exceptions';
import {
  INDIAN_MOBILE_REGEX,
  maskMobile,
  maskQrId,
  normalizeIndianMobile,
  toObjectId,
} from 'src/core/security/security.utils';
import {
  cityOf,
  hasLocation,
} from '../stastics/constants/indian-city-boundaries';
import {
  TRANSACTION_MODEL,
  TransactionDocument,
} from '../transaction/entity/transaction.entity';
import { PAID_STATUSES } from '../transaction/enum/transaction.enum';
import { CampaignHistoryQueryDTO } from './dto/campaign-history-query.dto';
import { ORDER_MODEL, OrderDocument } from './entity/order.entity';
import { QR_MODEL, QRDocument } from './entity/qr.entity';

/** One transaction, or a QR code nobody has redeemed. */
interface HistoryRow {
  qrID: string;
  serialID: string;
  scanned: boolean;
  reward: number;
  transactionID: string | null;
  status: string | null;
  name: string | null;
  mobile: string | null;
  email: string | null;
  payout: number | null;
  at: Date | null;
  city: string | null;
  lat: string | null;
  lon: string | null;
}

const sum = (values: number[]) =>
  Math.round(values.reduce((total, value) => total + (value || 0), 0) * 100) /
  100;

@Injectable()
export class CampaignHistoryService {
  constructor(
    @InjectModel(QR_MODEL) private readonly qrModel: Model<QRDocument>,
    @InjectModel(ORDER_MODEL)
    private readonly orderModel: Model<OrderDocument>,
    @InjectModel(TRANSACTION_MODEL)
    private readonly transactionModel: Model<TransactionDocument>,
  ) {}

  /** One page of rows, with totals over the whole campaign. */
  async getHistory(
    orderId: string,
    query: CampaignHistoryQueryDTO,
    isAdmin: boolean,
  ) {
    const { order, qrs, rows } = await this.load(orderId);
    const matching = this.select(rows, query, isAdmin);
    const { page, limit } = query;

    const scanned = qrs.filter((qr) => qr.isUsed);
    const transactions = rows.filter((row) => row.transactionID);
    const cities = new Map<string, number>();
    for (const { city } of transactions) {
      if (city) cities.set(city, (cities.get(city) ?? 0) + 1);
    }
    const generatedValue = sum(qrs.map((qr) => qr.amount));
    const scannedValue = sum(scanned.map((qr) => qr.amount));

    return {
      campaign: { code: order.orderId, product: order.productName ?? null },
      summary: {
        generated: qrs.length,
        scanned: scanned.length,
        unscanned: qrs.length - scanned.length,
        customers: new Set(
          transactions
            .map((row) => row.mobile)
            .filter((mobile) => INDIAN_MOBILE_REGEX.test(mobile ?? '')),
        ).size,
        transactions: transactions.length,
        scannedAmount: scannedValue,
        payoutAmount: sum(
          transactions
            .filter((row) => PAID_STATUSES.includes(row.status))
            .map((row) => row.payout),
        ),
        remainingReward: sum([generatedValue, -scannedValue]),
        cities: [...cities]
          .map(([city, count]) => ({ city, transactions: count }))
          .sort(
            (a, b) =>
              b.transactions - a.transactions || a.city.localeCompare(b.city),
          ),
      },
      total: matching.length,
      items: matching
        .slice((+page - 1) * +limit, +page * +limit)
        .map(({ lat, lon, ...row }) => ({
          ...row,
          qrID: isAdmin ? row.qrID : maskQrId(row.qrID),
          mobile: row.mobile && maskMobile(row.mobile),
          ...(isAdmin && lat ? { lat, lon } : {}),
        })),
    };
  }

  /** Admins only: full mobiles, but cities instead of coordinates. */
  async exportHistory(orderId: string, query: CampaignHistoryQueryDTO) {
    const { rows } = await this.load(orderId);
    return this.select(rows, query, true).map(({ lat, lon, ...row }) => row);
  }

  private async load(id: string) {
    const _id = toObjectId(id, 'orderId');
    const [order]: any[] = await this.orderModel.aggregate([
      { $match: { _id } },
      { $project: { orderId: 1, productName: 1 } },
    ]);
    if (!order) {
      throw new CustomHttpException('Campaign not found', HttpStatus.NOT_FOUND);
    }
    const qrs: any[] = await this.qrModel.aggregate([
      { $match: { order: _id } },
      { $project: { qrID: 1, serialID: 1, amount: 1, isUsed: 1 } },
      { $sort: { serialID: 1 } },
    ]);
    const qrById = new Map(qrs.map((qr) => [qr.qrID, qr]));
    const transactions: any[] = await this.transactionModel.aggregate([
      { $match: { qrID: { $in: [...qrById.keys()] } } },
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $project: {
          transactionID: 1,
          qrID: 1,
          payoutStatus: 1,
          name: 1,
          phone: 1,
          email: 1,
          amount: 1,
          createdAt: 1,
          lattitude: 1,
          longitude: 1,
        },
      },
    ]);

    const code = (qr: any) => ({
      qrID: qr.qrID,
      serialID: qr.serialID,
      scanned: !!qr.isUsed,
      reward: qr.amount,
    });
    const redeemed = new Set(transactions.map((row) => row.qrID));
    const rows: HistoryRow[] = [
      ...transactions.map((row) => {
        const located = hasLocation(row.lattitude, row.longitude);
        return {
          ...code(qrById.get(row.qrID)),
          transactionID: row.transactionID,
          status: row.payoutStatus,
          name: row.name || null,
          mobile: normalizeIndianMobile(row.phone) || null,
          email: row.email || null,
          payout: row.amount,
          at: row.createdAt,
          city: cityOf(row.lattitude, row.longitude),
          lat: located ? row.lattitude : null,
          lon: located ? row.longitude : null,
        };
      }),
      ...qrs
        .filter((qr) => !redeemed.has(qr.qrID))
        .map((qr) => ({
          ...code(qr),
          transactionID: null,
          status: null,
          name: null,
          mobile: null,
          email: null,
          payout: null,
          at: null,
          city: null,
          lat: null,
          lon: null,
        })),
    ];
    return { order, qrs, rows };
  }

  private select(
    rows: HistoryRow[],
    { search, show }: CampaignHistoryQueryDTO,
    isAdmin: boolean,
  ) {
    const text = search?.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (!show || row.scanned === (show === 'scanned')) &&
        (!text ||
          [row.transactionID, row.serialID, row.name, row.email, row.city].some(
            (value) => value?.toLowerCase().includes(text),
          ) ||
          row.mobile === normalizeIndianMobile(text) ||
          // Partial matches would let a non-admin guess a masked value
          (isAdmin
            ? !!row.mobile?.includes(text) || row.qrID.includes(text)
            : row.qrID === text)),
    );
  }
}
