import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { dayRange } from 'src/common/dto/date-range.dto';
import { normalizeIndianMobile } from 'src/core/security/security.utils';
import {
  RECHARGE_MODEL,
  RechargeDocument,
} from '../bankAccount/entity/recharge.entity';
import {
  FUND_REQUEST_MODEL,
  FundRequestDocument,
  FundRequestStatus,
} from '../fund-request/fund-request.entity';
import { campaignName, linkCampaigns } from '../qrs/campaign-link';
import { ORDER_MODEL, OrderDocument } from '../qrs/entity/order.entity';
import { QR_MODEL, QRDocument } from '../qrs/entity/qr.entity';
import { QR_STATE_TOTALS, qrState, qrStateFields } from '../qrs/qr-state';
import {
  centerOf,
  cityOf,
  placeOf,
  UNKNOWN_LOCATION,
} from '../stastics/constants/indian-city-boundaries';
import {
  TRANSACTION_MODEL,
  TransactionDocument,
} from '../transaction/entity/transaction.entity';
import {
  PAID_STATUSES,
  PayoutStatus,
} from '../transaction/enum/transaction.enum';
import { WALLET_MODEL, WalletDocument } from '../wallet/entity/wallet.entity';
import {
  ReportExportDTO,
  ReportFilterDTO,
  ReportRecordsDTO,
} from './dto/report-query.dto';
import {
  Campaign,
  campaignRows,
  checksOf,
  customerRows,
  defaultInterval,
  financeOf,
  hourOf,
  LEDGER,
  LedgerEntry,
  modeRows,
  Outcome,
  outcomesOf,
  percent,
  placeRows,
  productRows,
  qrTotals,
  retentionOf,
  round,
  Selection,
  trendOf,
  Txn,
  validMobile,
  weekdayOf,
} from './report-data';
import { formatDate, toCsv, toExcel, toPdf } from './report-files';
import {
  QrRow,
  ReportKey,
  REPORTS,
  reportsIn,
  RewardRow,
  Source,
  Viewer,
} from './report-tables';

const time = (value: Date) => new Date(value).getTime();

const outcomeOf = (status: string): Outcome => {
  if (PAID_STATUSES.includes(status)) return 'successful';
  if (status === PayoutStatus.PENDING) return 'pending';
  return status === PayoutStatus.REJECTED ? 'rejected' : 'failed';
};

/** Reports and their files, always worked out from the records themselves. */
@Injectable()
export class ReportService {
  constructor(
    @InjectModel(TRANSACTION_MODEL)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(QR_MODEL) private readonly qrModel: Model<QRDocument>,
    @InjectModel(ORDER_MODEL)
    private readonly orderModel: Model<OrderDocument>,
    @InjectModel(RECHARGE_MODEL)
    private readonly rechargeModel: Model<RechargeDocument>,
    @InjectModel(FUND_REQUEST_MODEL)
    private readonly fundRequestModel: Model<FundRequestDocument>,
    @InjectModel(WALLET_MODEL)
    private readonly walletModel: Model<WalletDocument>,
  ) {}

  async getAnalytics(filters: ReportFilterDTO) {
    const { selection, options, unlinkedQrs } = await this.load(filters);
    const { txns, from, to } = selection;
    const interval = filters.interval ?? defaultInterval(txns, from, to);
    const customers = customerRows(selection);
    const repeat = customers.filter((row) => row.scans > 1).length;

    const heatmap = Array.from({ length: 7 }, () => new Array(24).fill(0));
    for (const { at } of txns) heatmap[weekdayOf(at)][hourOf(at)]++;

    return {
      generatedAt: new Date(),
      options,
      unlinkedQrs,
      campaigns: campaignRows(selection).map((row) => ({
        id: row.id,
        code: row.code,
        product: row.product,
        active: row.active,
        generated: row.generated,
        scanned: row.scanned,
        scanRate: row.scanRate,
        budget: row.budget,
        used: row.used,
        remaining: row.remaining,
        spend: row.spend,
        transactions: row.transactions,
        customers: row.customers,
        paid: row.paid,
      })),
      qr: qrTotals(selection.campaigns),
      customers: {
        unique: customers.length,
        repeat,
        once: customers.length - repeat,
        repeatRate: percent(repeat, customers.length),
        withoutMobile: txns.filter((txn) => !txn.mobile).length,
        // No contact details here: the records list has them, masked
        top: [...customers]
          .sort((a, b) => b.paid - a.paid)
          .slice(0, 10)
          .map(({ id, name, scans, paid }) => ({ id, name, scans, paid })),
        months: retentionOf(selection),
      },
      finance: financeOf(selection),
      transactions: { ...outcomesOf(txns), modes: modeRows(txns) },
      cities: placeRows(txns, 'city').map((row) => ({
        ...row,
        ...centerOf(row.place),
      })),
      states: placeRows(txns, 'state'),
      regions: placeRows(txns, 'region'),
      products: productRows(selection),
      interval,
      trend: trendOf(txns, interval, from, to),
      heatmap,
      checks: checksOf(selection),
    };
  }

  /** One page of the records behind a figure. */
  async getRecords(query: ReportRecordsDTO, isAdmin: boolean) {
    const { selection } = await this.load(query);
    const source = await this.sourceFor([query.report], selection, query);
    const table = REPORTS[query.report].build(source, {
      isAdmin,
      forExport: false,
    });
    // Searches what is shown, so masked values can't be guessed
    const text = query.search?.trim().toLowerCase();
    const rows = text
      ? table.rows.filter((row) =>
          row.cells.some(
            (cell) =>
              typeof cell === 'string' && cell.toLowerCase().includes(text),
          ),
        )
      : table.rows;
    const start = (+query.page - 1) * +query.limit;
    return {
      title: table.title,
      note: table.note,
      columns: table.columns,
      total: rows.length,
      items: rows.slice(start, start + +query.limit),
    };
  }

  /** Admins only: see the controller. */
  async exportFile(query: ReportExportDTO) {
    const { selection, options } = await this.load(query);
    const { title, keys } = reportsIn(query.report);
    const source = await this.sourceFor(keys, selection, query);
    const viewer: Viewer = { isAdmin: true, forExport: true };
    const checks = checksOf(selection);
    const wrong = checks.filter((check) => !check.ok);
    const report = {
      title,
      details: [
        ['Generated (IST)', formatDate(new Date())],
        [
          'Date range',
          query.from || query.to
            ? `${query.from ?? 'the beginning'} to ${query.to ?? 'today'} (Indian days)`
            : 'All time',
        ],
        ['Filters', this.describe(query, options.campaigns)],
        ['Units', 'Amounts in Indian rupees (INR), times in IST'],
        [
          'Verified totals',
          wrong.length
            ? `MISMATCH: ${wrong.map((check) => check.name).join('; ')}`
            : `All ${checks.length} checks passed`,
        ],
      ] as [string, string][],
      tables: keys.map((key) => REPORTS[key].build(source, viewer)),
    };
    const write = { xlsx: toExcel, csv: toCsv, pdf: toPdf }[query.format];
    return write(report);
  }

  private describe(
    query: ReportFilterDTO,
    campaigns: { id: string; name: string }[],
  ) {
    const campaign = campaigns.find((row) => row.id === query.campaign);
    return (
      [
        ['Campaign', query.campaign && (campaign?.name ?? query.campaign)],
        ['Product', query.product],
        ['Cashback type', query.rewardType],
        ['City', query.city],
        ['State', query.state],
        ['Region', query.region],
        ['Status', query.status],
        ['Payment mode', query.mode?.toUpperCase()],
      ]
        .filter(([, value]) => value)
        .map(([label, value]) => `${label}: ${value}`)
        .join('; ') || 'None'
    );
  }

  /** Reads the records and applies the filters. */
  private async load(filters: ReportFilterDTO) {
    const [orders, rows]: any[][] = await Promise.all([
      this.orderModel.aggregate([
        {
          $project: {
            orderId: 1,
            productName: 1,
            rewardType: 1,
            rewardBudget: 1,
            isActive: 1,
            createdAt: 1,
            qrCharge: 1,
            gstCharges: 1,
          },
        },
      ]),
      this.transactionModel.aggregate([
        {
          $project: {
            transactionID: 1,
            qrID: 1,
            name: 1,
            email: 1,
            phone: 1,
            amount: 1,
            transactionCharge: 1,
            mode: 1,
            payoutStatus: 1,
            lattitude: 1,
            longitude: 1,
            remarks: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        },
      ]),
    ]);
    const [linkOf, totals, topUps, wallet] = await Promise.all([
      linkCampaigns(
        this.qrModel,
        this.orderModel,
        rows.map((row) => row.qrID),
      ),
      this.qrModel.aggregate([
        qrStateFields(
          orders
            .filter((order) => order.isActive !== false)
            .map((order) => order._id),
        ),
        { $group: { _id: '$order', ...QR_STATE_TOTALS } },
      ]),
      this.topUps(),
      this.walletModel.findOne().lean(),
    ]);

    const all = new Map<string, Campaign>();
    const totalsOf = new Map(totals.map((row: any) => [String(row._id), row]));
    for (const order of orders) {
      const id = String(order._id);
      const qr: any = totalsOf.get(id) ?? {};
      totalsOf.delete(id);
      all.set(id, {
        id,
        code: order.orderId ?? null,
        product: order.productName ?? null,
        rewardType: order.rewardType ?? 'fixed',
        active: order.isActive !== false,
        createdAt: order.createdAt,
        budget: round(qr.totalAmount ?? 0),
        used: round(qr.scannedAmount ?? 0),
        switchedOff: round(qr.disabledAmount ?? 0),
        approvedBudget: order.rewardBudget ?? null,
        fee: order.qrCharge ?? 0,
        gst: order.gstCharges ?? 0,
        generated: qr.totalQRs ?? 0,
        inactive: qr.inactiveQRs ?? 0,
        scanned: qr.scannedQRs ?? 0,
        disabled: qr.disabledQRs ?? 0,
        held: qr.heldQRs ?? 0,
        holdExpired: qr.expiredQRs ?? 0,
      });
    }

    const cities = new Map<string, string>();
    const everyTxn: Txn[] = rows
      .map((row) => {
        const link = linkOf(row.qrID);
        const spot = `${row.lattitude},${row.longitude}`;
        if (!cities.has(spot)) {
          cities.set(spot, cityOf(row.lattitude, row.longitude));
        }
        const city = cities.get(spot);
        const place = placeOf(city);
        return {
          id: String(row._id),
          transactionID: row.transactionID,
          qrID: row.qrID,
          serialID: link.serialID,
          campaignId: link.campaignId,
          code: link.code,
          product: link.product,
          rewardType: all.get(link.campaignId)?.rewardType ?? null,
          name: row.name?.trim() || null,
          email: row.email?.trim() || null,
          mobile: validMobile(normalizeIndianMobile(row.phone)),
          amount: row.amount ?? 0,
          charge: row.transactionCharge ?? 0,
          mode: row.mode?.toLowerCase() || null,
          outcome: outcomeOf(row.payoutStatus),
          at: row.createdAt,
          updatedAt: row.updatedAt ?? row.createdAt,
          city: place && city,
          state: place?.state ?? null,
          region: place?.region ?? null,
          remarks: row.remarks || null,
        };
      })
      .sort((a, b) => time(b.at) - time(a.at) || b.id.localeCompare(a.id));

    const firstSeen = new Map<string, Date>();
    for (const txn of everyTxn) {
      // Newest first: the last one written is the oldest
      if (txn.mobile) firstSeen.set(txn.mobile, txn.at);
    }

    const { campaign, product, rewardType, city, state, region } = filters;
    const range: any = dayRange(filters);
    const inRange = (at: Date) =>
      !range ||
      ((!range.$gte || time(at) >= time(range.$gte)) &&
        (!range.$lte || time(at) <= time(range.$lte)));
    const byCampaign = !!(campaign || product || rewardType);
    const byTransaction = !!(
      city ||
      state ||
      region ||
      filters.status ||
      filters.mode
    );

    const campaigns = [...all.values()].filter(
      (row) =>
        (!campaign || row.id === campaign) &&
        (!product || row.product === product) &&
        (!rewardType || row.rewardType === rewardType),
    );
    const ids = new Set(campaigns.map((row) => row.id));
    const campaignTxns = byCampaign
      ? everyTxn.filter((txn) => ids.has(txn.campaignId))
      : everyTxn;
    const wanted = campaignTxns.filter(
      (txn) =>
        (!city || (txn.city ?? UNKNOWN_LOCATION) === city) &&
        (!state || txn.state === state) &&
        (!region || txn.region === region) &&
        (!filters.status || txn.outcome === filters.status) &&
        (!filters.mode || txn.mode === filters.mode),
    );

    // A top-up belongs to no campaign and a campaign's fee to no city, so
    // each is only listed when nothing narrower was asked for.
    const ledger = [
      ...(byCampaign || byTransaction ? [] : topUps),
      ...(byTransaction ? [] : campaigns.flatMap(campaignEntries)),
      ...wanted.flatMap(payoutEntries),
    ]
      .filter((entry) => inRange(entry.at))
      .sort((a, b) => time(b.at) - time(a.at));

    const selection: Selection = {
      campaigns,
      txns: wanted.filter((txn) => inRange(txn.at)),
      campaignTxns,
      firstSeen,
      ledger,
      walletBalance: round(wallet?.currentBalance ?? 0),
      from: filters.from,
      to: filters.to,
    };
    const unique = (values: (string | null)[]) =>
      [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return {
      selection,
      /** Codes whose campaign no longer exists: in no figure here */
      unlinkedQrs: [...totalsOf.values()].reduce(
        (sum: number, row: any) => sum + row.totalQRs,
        0,
      ),
      options: {
        campaigns: [...all.values()]
          .map((row) => ({ id: row.id, name: campaignName(row) ?? row.id }))
          .sort((a, b) =>
            a.name.localeCompare(b.name, 'en', { numeric: true }),
          ),
        products: unique([...all.values()].map((row) => row.product)),
        cities: [
          ...unique(everyTxn.map((txn) => txn.city)),
          ...(everyTxn.some((txn) => !txn.city) 
            ? [UNKNOWN_LOCATION]
            : []),
        ],
        states: unique(everyTxn.map((txn) => txn.state)),
      },
    };
  }

  /** Money put into the wallet: both approval flows. */
  private async topUps(): Promise<LedgerEntry[]> {
    const [recharges, requests]: any[][] = await Promise.all([
      this.rechargeModel.aggregate([
        { $match: { isVerify: true } },
        { $project: { transactionId: 1, amount: 1, updatedAt: 1 } },
      ]),
      this.fundRequestModel.aggregate([
        { $match: { status: FundRequestStatus.APPROVED } },
        { $project: { requestId: 1, amount: 1, history: 1 } },
      ]),
    ]);
    const entry = (
      id: unknown,
      at: Date,
      reference: string,
      credit: number,
    ) => ({
      id: String(id),
      at,
      type: LEDGER.topUp,
      reference,
      campaignId: null,
      code: null,
      credit,
      debit: 0,
    });
    return [
      ...recharges.map((row) =>
        entry(row._id, row.updatedAt, 'Manual recharge', row.amount),
      ),
      ...requests.map((row) =>
        entry(
          row._id,
          row.history.find((e) => e.status === FundRequestStatus.APPROVED).at,
          row.requestId,
          row.amount,
        ),
      ),
    ];
  }

  /** Narrows a selection to one chart mark and reads the QR rows if needed. */
  private async sourceFor(
    keys: ReportKey[],
    selection: Selection,
    query: ReportFilterDTO & Partial<Omit<ReportRecordsDTO, 'report'>>,
  ): Promise<Source> {
    const { weekday, hour, visits, active, qrState: state } = query;
    let { txns, campaigns } = selection;
    // The app's ValidationPipe checks query values but leaves them as text
    if (weekday !== undefined) {
      txns = txns.filter((txn) => weekdayOf(txn.at) === +weekday);
    }
    if (hour !== undefined)
      txns = txns.filter((txn) => hourOf(txn.at) === +hour);
    if (visits) {
      const mobiles = new Set(
        customerRows(selection)
          .filter((row) => row.scans > 1 === (visits === 'repeat'))
          .map((row) => row.mobile),
      );
      txns = txns.filter((txn) => mobiles.has(txn.mobile));
    }
    const wantsQrs = keys.includes('qrs');
    if (active && !wantsQrs) {
      campaigns = campaigns.filter(
        (row) => row.active === (active === 'active'),
      );
    }
    const narrowed = { ...selection, txns, campaigns };
    const qrs = wantsQrs
      ? (await this.qrRows(narrowed)).filter(
          (row) =>
            (!active || row.active === (active === 'active')) &&
            (!state ||
              (state === 'Unscanned'
                ? row.state !== 'Scanned'
                : state === 'Available'
                  ? ['Available', 'Hold expired'].includes(row.state)
                  : row.state === state)),
        )
      : [];
    return {
      selection: narrowed,
      qrs,
      rewards: keys.includes('rewards') ? await this.rewardRows(narrowed) : [],
      interval: query.interval,
    };
  }

  private async qrRows({ campaigns, campaignTxns }: Selection) {
    const byId = new Map(campaigns.map((row) => [row.id, row]));
    // Newest first, so the first one kept is the one that used the code
    const scans = new Map<string, Txn>();
    for (const txn of campaignTxns) {
      const paidOrPending = ['successful', 'pending'].includes(txn.outcome);
      if (paidOrPending && !scans.has(txn.qrID)) scans.set(txn.qrID, txn);
    }
    const qrs: any[] = await this.qrModel.aggregate([
      {
        $project: {
          qrID: 1,
          serialID: 1,
          order: 1,
          amount: 1,
          isUsed: 1,
          isActive: 1,
          inProgress: 1,
          expiresAt: 1,
          createdAt: 1,
        },
      },
    ]);
    const now = new Date();
    return qrs
      .filter((qr) => byId.has(String(qr.order)))
      .map((qr): QrRow => {
        const campaign = byId.get(String(qr.order));
        const scan = qr.isUsed ? scans.get(qr.qrID) : undefined;
        return {
          id: String(qr._id ?? qr.qrID),
          qrID: qr.qrID,
          serialID: qr.serialID,
          code: campaign.code,
          product: campaign.product,
          reward: qr.amount ?? 0,
          // As counted: off when the campaign is off
          active: qr.isActive !== false && campaign.active,
          state: qrState(qr, campaign.active, now),
          createdAt: qr.createdAt ?? null,
          scannedAt: scan?.at ?? null,
          city: scan ? (scan.city ?? UNKNOWN_LOCATION) : null,
        };
      })
      .sort((a, b) =>
        String(a.serialID).localeCompare(String(b.serialID), 'en', {
          numeric: true,
        }),
      );
  }

  private async rewardRows({ campaigns }: Selection): Promise<RewardRow[]> {
    const rows: any[] = await this.qrModel.aggregate([
      {
        $group: {
          _id: { order: '$order', amount: '$amount' },
          generated: { $sum: 1 },
          scanned: { $sum: { $cond: [{ $eq: ['$isUsed', true] }, 1, 0] } },
        },
      },
    ]);
    const byId = new Map(campaigns.map((row) => [row.id, row]));
    return rows
      .filter((row) => byId.has(String(row._id.order)))
      .map((row) => {
        const { code, product, rewardType } = byId.get(String(row._id.order));
        return {
          code,
          product,
          rewardType,
          amount: row._id.amount ?? 0,
          generated: row.generated,
          scanned: row.scanned,
        };
      })
      .sort(
        (a, b) =>
          String(b.code).localeCompare(String(a.code), 'en', {
            numeric: true,
          }) || a.amount - b.amount,
      );
  }
}

const campaignEntries = (campaign: Campaign): LedgerEntry[] =>
  [
    { type: LEDGER.fee, debit: campaign.fee },
    { type: LEDGER.gst, debit: campaign.gst },
  ]
    .filter((entry) => entry.debit > 0)
    .map((entry) => ({
      id: `${campaign.id} ${entry.type}`,
      at: campaign.createdAt,
      reference: campaign.code,
      campaignId: campaign.id,
      code: campaign.code,
      credit: 0,
      ...entry,
    }));

/** What the payout took from the wallet, and gave back if it failed. */
function payoutEntries(txn: Txn): LedgerEntry[] {
  const refunded = txn.outcome === 'rejected' || txn.outcome === 'failed';
  const entry = (type: string, at: Date, debit: number, credit: number) => ({
    id: `${txn.id} ${type}`,
    at,
    type,
    reference: txn.transactionID,
    campaignId: txn.campaignId,
    code: txn.code,
    debit,
    credit,
  });
  return [
    entry(LEDGER.payout, txn.at, txn.amount, 0),
    entry(LEDGER.charge, txn.at, txn.charge, 0),
    ...(refunded
      ? [
          entry(LEDGER.refund, txn.updatedAt, 0, txn.amount),
          entry(LEDGER.chargeRefund, txn.updatedAt, 0, txn.charge),
        ]
      : []),
  ].filter((row) => row.debit > 0 || row.credit > 0);
}
