import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  INDIAN_MOBILE_REGEX,
  maskMobile,
  maskQrId,
  normalizeIndianMobile,
} from 'src/core/security/security.utils';
import { ORDER_MODEL, OrderDocument } from '../qrs/entity/order.entity';
import { QR_MODEL, QRDocument } from '../qrs/entity/qr.entity';
import {
  cityOf,
  cityOptions,
  hasLocation,
  UNKNOWN_LOCATION,
} from '../stastics/constants/indian-city-boundaries';
import {
  TRANSACTION_MODEL,
  TransactionDocument,
} from '../transaction/entity/transaction.entity';
import { PAID_STATUSES } from '../transaction/enum/transaction.enum';
import { sortBy } from 'src/utils/sort';
import {
  campaignName,
  campaignOptions,
  linkCampaigns,
} from '../qrs/campaign-link';
import { CustomerQueryDTO } from './dto/customer-query.dto';

interface Scan {
  transactionID: string;
  at: Date;
  qrID: string;
  serialID: string | null;
  campaignId: string | null;
  campaignCode: string | null;
  campaignProduct: string | null;
  amount: number;
  status: string;
  /** Or UNKNOWN_LOCATION */
  city: string;
  lat: string | null;
  lon: string | null;
}

interface Customer {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  /** Distinct QR codes */
  scans: number;
  /** Payout attempts */
  transactions: number;
  scannedValue: number;
  amountPaid: number;
  cities: string[];
  campaigns: string[];
  firstScanAt: Date;
  lastScanAt: Date;
  /** Oldest first */
  events: Scan[];
}

/**
 * normalizeIndianMobile() as pipeline stages. Transactions without a valid
 * mobile can't be tied to a customer and are left out.
 */
const WITH_MOBILE: any[] = [
  {
    $addFields: {
      digits: {
        $reduce: {
          input: {
            $regexFindAll: {
              input: { $ifNull: ['$phone', ''] },
              regex: '[0-9]+',
            },
          },
          initialValue: '',
          in: { $concat: ['$$value', '$$this.match'] },
        },
      },
    },
  },
  {
    $addFields: {
      mobile: {
        $switch: {
          branches: [
            {
              case: {
                $regexMatch: { input: '$digits', regex: '^91[0-9]{10}$' },
              },
              then: { $substrCP: ['$digits', 2, 10] },
            },
            {
              case: {
                $regexMatch: { input: '$digits', regex: '^0[0-9]{10}$' },
              },
              then: { $substrCP: ['$digits', 1, 10] },
            },
          ],
          default: '$digits',
        },
      },
    },
  },
  { $match: { mobile: INDIAN_MOBILE_REGEX } },
];

/** A customer is one mobile number that has scanned a QR code. */
@Injectable()
export class CustomerService {
  constructor(
    @InjectModel(TRANSACTION_MODEL)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(QR_MODEL) private readonly qrModel: Model<QRDocument>,
    @InjectModel(ORDER_MODEL)
    private readonly orderModel: Model<OrderDocument>,
  ) {}

  async countCustomers(): Promise<number> {
    const [row] = await this.transactionModel.aggregate([
      ...WITH_MOBILE,
      { $group: { _id: '$mobile' } },
      { $count: 'total' },
    ]);
    return row?.total ?? 0;
  }

  /** One page of customers, with totals over every customer that matches. */
  async getCustomers(query: CustomerQueryDTO, isAdmin: boolean) {
    const all = await this.loadCustomers();
    const matching = this.select(all, query, isAdmin);
    const { page, limit } = query;
    const scans = all.flatMap((customer) => customer.events);

    return {
      total: matching.length,
      page: +page,
      maxPage: Math.max(1, Math.ceil(matching.length / +limit)),
      summary: {
        customers: matching.length,
        amountPaid: sum(matching.map((customer) => customer.amountPaid)),
        transactions: sum(matching.map((customer) => customer.transactions)),
      },
      // Counted on the Dashboard, but not tied to any customer
      withoutMobile:
        (await this.transactionModel.countDocuments()) - scans.length,
      options: {
        cities: cityOptions(scans.map((scan) => scan.city)),
        campaigns: campaignOptions(
          scans.map((scan) => ({
            serialID: scan.serialID,
            campaignId: scan.campaignId,
            code: scan.campaignCode,
            product: scan.campaignProduct,
          })),
        ),
      },
      items: matching
        .slice((+page - 1) * +limit, +page * +limit)
        .map((customer) => this.toPortal(customer, isAdmin)),
    };
  }

  /**
   * Every scan of one customer, newest first, or only those in one campaign.
   * Null when the id is unknown.
   */
  async getHistory(id: string, isAdmin: boolean, campaign?: string) {
    const customer = (await this.loadCustomers()).find((c) => c.id === id);
    if (!customer) return null;
    return {
      customer: this.toPortal(customer, isAdmin),
      events: customer.events
        .filter((scan) => !campaign || scan.campaignId === campaign)
        .reverse()
        .map((scan) => ({
          transactionID: scan.transactionID,
          scannedAt: scan.at,
          qrID: isAdmin ? scan.qrID : maskQrId(scan.qrID),
          serialID: scan.serialID,
          campaignCode: scan.campaignCode,
          campaign: scan.campaignProduct,
          amount: scan.amount,
          status: scan.status,
          city: scan.city,
          ...(isAdmin && scan.lat ? { lat: scan.lat, lon: scan.lon } : {}),
        })),
    };
  }

  /** Admins only. Full mobile numbers, but cities instead of coordinates. */
  async exportCustomers(query: CustomerQueryDTO) {
    return this.select(await this.loadCustomers(), query, true).map(
      ({ id, events, ...customer }) => customer,
    );
  }

  /**
   * Builds each customer from their transactions. City names come from
   * coordinates, which Mongo can't resolve, so filtering happens here.
   */
  private async loadCustomers(): Promise<Customer[]> {
    const rows: any[] = await this.transactionModel.aggregate([
      ...WITH_MOBILE,
      { $sort: { createdAt: 1, _id: 1 } },
      {
        $project: {
          mobile: 1,
          name: 1,
          email: 1,
          transactionID: 1,
          qrID: 1,
          amount: 1,
          payoutStatus: 1,
          lattitude: 1,
          longitude: 1,
          createdAt: 1,
        },
      },
    ]);
    const linkOf = await linkCampaigns(
      this.qrModel,
      this.orderModel,
      rows.map((row) => row.qrID),
    );

    const byMobile = new Map<string, any[]>();
    for (const row of rows) {
      if (!byMobile.has(row.mobile)) byMobile.set(row.mobile, []);
      byMobile.get(row.mobile).push(row);
    }

    return [...byMobile].map(([mobile, own]) => {
      const events: Scan[] = own.map((row) => {
        const link = linkOf(row.qrID);
        const located = hasLocation(row.lattitude, row.longitude);
        return {
          transactionID: row.transactionID,
          at: row.createdAt,
          qrID: row.qrID,
          serialID: link.serialID,
          campaignId: link.campaignId,
          campaignCode: link.code,
          campaignProduct: link.product,
          amount: row.amount,
          status: row.payoutStatus,
          city: cityOf(row.lattitude, row.longitude),
          lat: located ? row.lattitude : null,
          lon: located ? row.longitude : null,
        };
      });
      // A failed payout can be retried: the same code is still one scan
      const codes = new Map(events.map((scan) => [scan.qrID, scan.amount]));
      const latest = (field: string) =>
        own
          .map((row) => row[field]?.trim())
          .filter(Boolean)
          .pop() ?? null;

      return {
        // Identifies the customer in URLs without revealing the mobile
        id: String(own[0]._id),
        name: latest('name'),
        mobile,
        email: latest('email'),
        scans: codes.size,
        transactions: events.length,
        scannedValue: sum([...codes.values()]),
        amountPaid: sum(
          events
            .filter((scan) => PAID_STATUSES.includes(scan.status))
            .map((scan) => scan.amount),
        ),
        cities: cityOptions(events.map((scan) => scan.city)),
        campaigns: unique(
          events.map((scan) =>
            campaignName({
              code: scan.campaignCode,
              product: scan.campaignProduct,
            }),
          ),
        ),
        firstScanAt: events[0].at,
        lastScanAt: events[events.length - 1].at,
        events,
      };
    });
  }

  /** Filters choose customers; the figures of each customer stay lifetime. */
  private select(
    customers: Customer[],
    query: CustomerQueryDTO,
    isAdmin: boolean,
  ) {
    const { city, campaign, minScans, maxScans, minAmount, maxAmount } = query;
    const from = query.from && new Date(`${query.from}T00:00:00+05:30`);
    const to = query.to && new Date(`${query.to}T23:59:59.999+05:30`);
    const between = (value: number, min = 0, max = Infinity) =>
      value >= min && value <= max;

    const matching = customers.filter(
      (customer) =>
        this.matchesSearch(customer, query.search?.trim(), isAdmin) &&
        between(customer.scans, minScans, maxScans) &&
        between(customer.amountPaid, minAmount, maxAmount) &&
        // One and the same scan has to meet all three
        customer.events.some(
          (scan) =>
            (!city || scan.city === city) &&
            (!campaign || scan.campaignId === campaign) &&
            (!from || scan.at >= from) &&
            (!to || scan.at <= to),
        ),
    );
    return sortBy(
      matching.sort((a, b) => a.id.localeCompare(b.id)),
      (customer) => sortValue(customer, query.sortBy ?? 'lastScanAt'),
      query.sortDir ?? 'desc',
    );
  }

  private matchesSearch(
    customer: Customer,
    search: string | undefined,
    isAdmin: boolean,
  ) {
    if (!search) return true;
    const text = search.toLowerCase();
    return (
      !!customer.name?.toLowerCase().includes(text) ||
      !!customer.email?.toLowerCase().includes(text) ||
      customer.mobile === normalizeIndianMobile(search) ||
      // Partial matches would let a non-admin guess a masked number
      (isAdmin && customer.mobile.includes(text))
    );
  }

  /** What the portal may show: masked mobile, coordinates for admins only. */
  private toPortal({ events, ...customer }: Customer, isAdmin: boolean) {
    const places = new Map(
      events
        .filter((scan) => scan.lat)
        .map((scan) => [
          `${scan.lat},${scan.lon}`,
          { city: scan.city, lat: scan.lat, lon: scan.lon },
        ]),
    );
    return {
      ...customer,
      mobile: maskMobile(customer.mobile),
      ...(isAdmin ? { locations: [...places.values()] } : {}),
    };
  }
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values.filter((value) => value != null))];
}

const sum = (values: number[]) =>
  Math.round(values.reduce((total, value) => total + (value || 0), 0) * 100) /
  100;

function sortValue(
  customer: Customer,
  field: CustomerQueryDTO['sortBy'],
): string | number | Date | null {
  if (field === 'city') {
    // In order already, and unknown places go last whichever way it is sorted
    const [first] = customer.cities;
    return first === UNKNOWN_LOCATION ? null : first;
  }
  if (field === 'campaign') return [...customer.campaigns].sort()[0] ?? null;
  return customer[field];
}
