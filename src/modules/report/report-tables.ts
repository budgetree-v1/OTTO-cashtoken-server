import { maskMobile, maskQrId } from 'src/core/security/security.utils';
import {
  campaignRows,
  checksOf,
  customerRows,
  defaultInterval,
  financeOf,
  Interval,
  modeRows,
  outcomesOf,
  percent,
  placeRows,
  productRows,
  qrTotals,
  retentionOf,
  Selection,
  sumOf,
  trendOf,
  Txn,
} from './report-data';
import { UNKNOWN_LOCATION } from '../stastics/constants/indian-city-boundaries';

export type Cell = string | number | Date | boolean | null;
export type Format =
  | 'text'
  | 'number'
  | 'count'
  | 'amount'
  | 'percent'
  | 'date';

interface Column<T> {
  header: string;
  /** text when missing. Amounts are in INR, dates in Indian time. */
  format?: Format;
  value: (row: T, viewer: Viewer) => Cell | undefined;
  /** Added up in the last row */
  total?: boolean;
  /** Relative width */
  width?: number;
}

/** Full mobiles are for the admin export only, never for the screen. */
export interface Viewer {
  isAdmin: boolean;
  forExport: boolean;
}

export interface Table {
  title: string;
  note?: string;
  columns: { header: string; format: Format; width: number }[];
  rows: { id: string; cells: Cell[] }[];
  /** null when no column can be added up */
  totals: Cell[] | null;
}

export interface QrRow {
  id: string;
  qrID: string;
  serialID: string;
  code: string | null;
  product: string | null;
  reward: number;
  active: boolean;
  state: string;
  createdAt: Date;
  scannedAt: Date | null;
  city: string | null;
}

export interface RewardRow {
  code: string | null;
  product: string | null;
  rewardType: string;
  amount: number;
  generated: number;
  scanned: number;
}

/** Everything a table can be made from. The QR rows are read when needed. */
export interface Source {
  selection: Selection;
  qrs: QrRow[];
  rewards: RewardRow[];
  interval?: Interval;
}

function table<T>(
  title: string,
  rowsOf: (source: Source) => T[],
  idOf: (row: NoInfer<T>, index: number) => string,
  columns: Column<NoInfer<T>>[],
  note?: string,
) {
  return {
    title,
    build(source: Source, viewer: Viewer): Table {
      const rows = rowsOf(source).map((row, index) => ({
        id: idOf(row, index),
        cells: columns.map((column) => column.value(row, viewer) ?? null),
      }));
      const totals = columns.some((column) => column.total)
        ? columns.map((column, i) =>
            column.total
              ? sumOf(rows, (row) => Number(row.cells[i]))
              : i === 0
                ? 'Total'
                : null,
          )
        : null;
      return {
        title,
        note,
        columns: columns.map(({ header, format = 'text', width = 1 }) => ({
          header,
          format,
          width,
        })),
        rows,
        totals,
      };
    },
  };
}

const mobile = (value: string | null, viewer: Viewer) =>
  value && (viewer.forExport && viewer.isAdmin ? value : maskMobile(value));
const qrID = (value: string, viewer: Viewer) =>
  viewer.isAdmin ? value : maskQrId(value);
const title = (text: string | null) =>
  text && text.charAt(0).toUpperCase() + text.slice(1);

const txnColumns: Column<Txn>[] = [
  {
    header: 'Date & Time (IST)',
    format: 'date',
    value: (t) => t.at,
    width: 1.4,
  },
  { header: 'Transaction ID', value: (t) => t.transactionID, width: 2 },
  { header: 'Campaign Code', value: (t) => t.code },
  { header: 'Product', value: (t) => t.product, width: 1.2 },
  { header: 'QR ID', value: (t, viewer) => qrID(t.qrID, viewer), width: 1.8 },
  { header: 'Serial ID', value: (t) => t.serialID },
  { header: 'Customer', value: (t) => t.name, width: 1.3 },
  { header: 'Mobile', value: (t, viewer) => mobile(t.mobile, viewer) },
  { header: 'Email', value: (t) => t.email, width: 1.6 },
  { header: 'City', value: (t) => t.city ?? UNKNOWN_LOCATION },
  { header: 'State', value: (t) => t.state },
  { header: 'Payment Mode', value: (t) => t.mode?.toUpperCase(), width: 0.8 },
  {
    header: 'Amount (INR)',
    format: 'amount',
    value: (t) => t.amount,
    total: true,
  },
  {
    header: 'Payout Charge (INR)',
    format: 'amount',
    value: (t) => t.charge,
    total: true,
  },
  { header: 'Status', value: (t) => title(t.outcome) },
];

const byId = (row: { id: string }) => row.id;
const byIndex = (_: unknown, index: number) => String(index);

type Metric = [
  section: string,
  metric: string,
  value: number,
  unit: 'count' | 'INR' | '%',
  basis: string,
];

const PERIOD = 'Matches every filter';
const NOW = 'Now, for the selected campaigns';

function summary({ selection }: Source): Metric[] {
  const { campaigns, txns } = selection;
  const qr = qrTotals(campaigns);
  const outcomes = outcomesOf(txns);
  const finance = financeOf(selection);
  const customers = customerRows(selection);
  const repeat = customers.filter((row) => row.scans > 1).length;
  return [
    ['Campaigns', 'Total campaigns', campaigns.length, 'count', NOW],
    [
      'Campaigns',
      'Active campaigns',
      campaigns.filter((c) => c.active).length,
      'count',
      NOW,
    ],
    ['QR codes', 'Generated', qr.generated, 'count', NOW],
    ['QR codes', 'Active', qr.active, 'count', NOW],
    ['QR codes', 'Inactive', qr.inactive, 'count', NOW],
    ['QR codes', 'Scanned', qr.scanned, 'count', NOW],
    ['QR codes', 'Unscanned', qr.unscanned, 'count', NOW],
    ['QR codes', 'On hold (being redeemed)', qr.onHold, 'count', NOW],
    ['QR codes', 'Disabled', qr.disabled, 'count', NOW],
    ['QR codes', 'Available', qr.available, 'count', NOW],
    ['QR codes', 'Available after a lapsed hold', qr.holdExpired, 'count', NOW],
    ['QR codes', 'Scan rate', qr.scanRate, '%', NOW],
    ['Customers', 'Unique customers', customers.length, 'count', PERIOD],
    [
      'Customers',
      'Repeat customers (2 or more QR codes)',
      repeat,
      'count',
      PERIOD,
    ],
    [
      'Customers',
      'Repeat rate',
      percent(repeat, customers.length),
      '%',
      PERIOD,
    ],
    ['Transactions', 'Total transactions', outcomes.total, 'count', PERIOD],
    ['Transactions', 'Successful', outcomes.successful, 'count', PERIOD],
    ['Transactions', 'Pending', outcomes.pending, 'count', PERIOD],
    ['Transactions', 'Rejected', outcomes.rejected, 'count', PERIOD],
    [
      'Transactions',
      'Failed (older records)',
      outcomes.failed,
      'count',
      PERIOD,
    ],
    [
      'Transactions',
      'Success rate (pending left out)',
      outcomes.successRate,
      '%',
      PERIOD,
    ],
    [
      'Financial',
      'Reward value of all QR codes',
      finance.rewardValue,
      'INR',
      NOW,
    ],
    [
      'Financial',
      'Reward value of scanned QR codes',
      finance.scannedValue,
      'INR',
      NOW,
    ],
    ['Financial', 'Unused rewards', finance.unusedRewards, 'INR', NOW],
    [
      'Financial',
      'Of these, on codes that are switched off',
      finance.switchedOffRewards,
      'INR',
      NOW,
    ],
    ['Financial', 'Paid out to customers', finance.paid, 'INR', PERIOD],
    ['Financial', 'Payouts pending', finance.pending, 'INR', PERIOD],
    ['Financial', 'Platform fees', finance.platformFee, 'INR', PERIOD],
    ['Financial', 'GST on platform fees', finance.gst, 'INR', PERIOD],
    [
      'Financial',
      'Payout charges, less refunds',
      finance.payoutCharges,
      'INR',
      PERIOD,
    ],
    ['Wallet', 'Recorded credits', finance.credits, 'INR', PERIOD],
    ['Wallet', 'Recorded debits', finance.debits, 'INR', PERIOD],
    [
      'Wallet',
      'Wallet balance',
      finance.walletBalance,
      'INR',
      'Now, whatever the filters',
    ],
  ];
}

const placeColumns = (
  header: string,
): Column<ReturnType<typeof placeRows>[number]>[] => [
  { header, value: (r) => r.place ?? UNKNOWN_LOCATION, width: 1.5 },
  ...(header === 'City'
    ? ([
        { header: 'State', value: (r) => r.state, width: 1.3 },
        { header: 'Region', value: (r) => r.region },
      ] as Column<ReturnType<typeof placeRows>[number]>[])
    : []),
  {
    header: 'Transactions',
    format: 'count',
    value: (r) => r.transactions,
    total: true,
  },
  {
    header: 'Successful',
    format: 'count',
    value: (r) => r.successful,
    total: true,
  },
  { header: 'Unique Customers', format: 'count', value: (r) => r.customers },
  {
    header: 'Paid Out (INR)',
    format: 'amount',
    value: (r) => r.paid,
    total: true,
  },
  {
    header: 'Share of Transactions (%)',
    format: 'percent',
    value: (r) => r.share,
  },
];

/** Every report. The screen, the drill-down and all file types use these. */
export const REPORTS = {
  summary: table<Metric>('Business summary', summary, byIndex, [
    { header: 'Section', value: (m) => m[0] },
    { header: 'Metric', value: (m) => m[1], width: 2 },
    { header: 'Value', format: 'number', value: (m) => m[2] },
    { header: 'Unit', value: (m) => m[3], width: 0.6 },
    { header: 'Basis', value: (m) => m[4], width: 1.6 },
  ]),
  checks: table(
    'Verified totals',
    ({ selection }) => checksOf(selection),
    byIndex,
    [
      { header: 'Check', value: (c) => c.name, width: 3 },
      { header: 'Total', format: 'number', value: (c) => c.total },
      { header: 'Sum of Parts', format: 'number', value: (c) => c.parts },
      { header: 'Result', value: (c) => (c.ok ? 'OK' : 'MISMATCH') },
    ],
  ),
  campaigns: table(
    'Campaign performance and budget',
    ({ selection }) =>
      campaignRows(selection).sort(
        (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
      ),
    byId,
    [
      { header: 'Campaign Code', value: (c) => c.code, width: 1.2 },
      { header: 'Product', value: (c) => c.product, width: 1.4 },
      { header: 'Cashback Type', value: (c) => title(c.rewardType) },
      { header: 'Active', value: (c) => (c.active ? 'Yes' : 'No'), width: 0.6 },
      {
        header: 'Created (IST)',
        format: 'date',
        value: (c) => c.createdAt,
        width: 1.4,
      },
      {
        header: 'QRs Generated',
        format: 'count',
        value: (c) => c.generated,
        total: true,
      },
      {
        header: 'QRs Scanned',
        format: 'count',
        value: (c) => c.scanned,
        total: true,
      },
      { header: 'Scan Rate (%)', format: 'percent', value: (c) => c.scanRate },
      {
        header: 'Reward Budget (INR)',
        format: 'amount',
        value: (c) => c.budget,
        total: true,
      },
      {
        header: 'Budget Used (INR)',
        format: 'amount',
        value: (c) => c.used,
        total: true,
      },
      {
        header: 'Budget Remaining (INR)',
        format: 'amount',
        value: (c) => c.remaining,
        total: true,
      },
      {
        header: 'Total Spend (INR)',
        format: 'amount',
        value: (c) => c.spend,
        total: true,
      },
      {
        header: 'Transactions*',
        format: 'count',
        value: (c) => c.transactions,
        total: true,
      },
      {
        header: 'Unique Customers*',
        format: 'count',
        value: (c) => c.customers,
      },
      {
        header: 'Paid Out* (INR)',
        format: 'amount',
        value: (c) => c.paid,
        total: true,
      },
    ],
    '* Follows every filter. The other columns are the campaign as it is now. Total spend is payouts and their charges, plus platform fee and GST, over the campaign’s lifetime.',
  ),
  rewards: table<RewardRow>(
    'Reward distribution',
    ({ rewards }) => rewards,
    byIndex,
    [
      { header: 'Campaign Code', value: (r) => r.code, width: 1.2 },
      { header: 'Product', value: (r) => r.product, width: 1.4 },
      { header: 'Cashback Type', value: (r) => title(r.rewardType) },
      {
        header: 'Reward per QR (INR)',
        format: 'amount',
        value: (r) => r.amount,
      },
      {
        header: 'QRs Generated',
        format: 'count',
        value: (r) => r.generated,
        total: true,
      },
      {
        header: 'QRs Scanned',
        format: 'count',
        value: (r) => r.scanned,
        total: true,
      },
      {
        header: 'Reward Value (INR)',
        format: 'amount',
        value: (r) => r.amount * r.generated,
        total: true,
      },
      {
        header: 'Scanned Value (INR)',
        format: 'amount',
        value: (r) => r.amount * r.scanned,
        total: true,
      },
    ],
  ),
  products: table(
    'Product performance',
    ({ selection }) => productRows(selection),
    byIndex,
    [
      {
        header: 'Product',
        value: (p) => p.product ?? 'No product',
        width: 1.6,
      },
      {
        header: 'Campaigns',
        format: 'count',
        value: (p) => p.campaigns,
        total: true,
      },
      {
        header: 'QRs Generated',
        format: 'count',
        value: (p) => p.generated,
        total: true,
      },
      {
        header: 'QRs Scanned',
        format: 'count',
        value: (p) => p.scanned,
        total: true,
      },
      { header: 'Scan Rate (%)', format: 'percent', value: (p) => p.scanRate },
      {
        header: 'Reward Budget (INR)',
        format: 'amount',
        value: (p) => p.budget,
        total: true,
      },
      {
        header: 'Transactions',
        format: 'count',
        value: (p) => p.transactions,
        total: true,
      },
      {
        header: 'Unique Customers',
        format: 'count',
        value: (p) => p.customers,
      },
      {
        header: 'Paid Out (INR)',
        format: 'amount',
        value: (p) => p.paid,
        total: true,
      },
    ],
  ),
  customers: table(
    'Customer master',
    ({ selection }) => customerRows(selection),
    byId,
    [
      { header: 'Customer', value: (c) => c.name, width: 1.4 },
      { header: 'Mobile', value: (c, viewer) => mobile(c.mobile, viewer) },
      { header: 'Email', value: (c) => c.email, width: 1.7 },
      {
        header: 'QR Scans',
        format: 'count',
        value: (c) => c.scans,
        total: true,
        width: 0.7,
      },
      {
        header: 'Transactions',
        format: 'count',
        value: (c) => c.transactions,
        total: true,
        width: 0.8,
      },
      {
        header: 'Scanned Value (INR)',
        format: 'amount',
        value: (c) => c.scannedValue,
        total: true,
      },
      {
        header: 'Paid Out (INR)',
        format: 'amount',
        value: (c) => c.paid,
        total: true,
      },
      {
        header: 'Type',
        value: (c) => (c.scans > 1 ? 'Repeat' : 'One scan'),
        width: 0.7,
      },
      {
        header: 'Cities',
        value: (c) => c.cities.join(', ') || null,
        width: 1.4,
      },
      {
        header: 'Campaigns',
        value: (c) => c.campaigns.join(', ') || null,
        width: 1.6,
      },
      {
        header: 'First Scan Ever (IST)',
        format: 'date',
        value: (c) => c.firstEver,
        width: 1.4,
      },
      {
        header: 'Last Scan (IST)',
        format: 'date',
        value: (c) => c.lastAt,
        width: 1.4,
      },
    ],
    'One mobile number is one customer. Figures cover the selected transactions only.',
  ),
  scans: table(
    'Customer scan history',
    ({ selection }) =>
      selection.txns
        .filter((txn) => txn.mobile)
        .sort((a, b) => a.mobile.localeCompare(b.mobile) || +b.at - +a.at),
    byId,
    [
      { header: 'Customer', value: (t) => t.name, width: 1.4 },
      { header: 'Mobile', value: (t, viewer) => mobile(t.mobile, viewer) },
      {
        header: 'Scanned At (IST)',
        format: 'date',
        value: (t) => t.at,
        width: 1.4,
      },
      { header: 'Campaign Code', value: (t) => t.code },
      { header: 'Product', value: (t) => t.product, width: 1.3 },
      {
        header: 'QR ID',
        value: (t, viewer) => qrID(t.qrID, viewer),
        width: 1.8,
      },
      { header: 'Serial ID', value: (t) => t.serialID },
      { header: 'City', value: (t) => t.city ?? UNKNOWN_LOCATION },
      {
        header: 'Amount (INR)',
        format: 'amount',
        value: (t) => t.amount,
        total: true,
      },
      { header: 'Status', value: (t) => title(t.outcome) },
    ],
  ),
  retention: table(
    'Customer retention by month',
    ({ selection }) => retentionOf(selection),
    (row) => row.month,
    [
      { header: 'Month', value: (r) => r.month },
      { header: 'Customers', format: 'count', value: (r) => r.customers },
      {
        header: 'New',
        format: 'count',
        value: (r) => r.newCustomers,
        total: true,
      },
      { header: 'Returning', format: 'count', value: (r) => r.returning },
      {
        header: 'Back From Previous Month',
        format: 'count',
        value: (r) => r.retained,
      },
      {
        header: 'Retention (%)',
        format: 'percent',
        value: (r) => r.retentionRate,
      },
    ],
    'New: first scan ever was that month. Retention: share of the previous month’s customers who scanned again.',
  ),
  qrs: table<QrRow>(
    'QR master',
    ({ qrs }) => qrs,
    byId,
    [
      { header: 'Serial ID', value: (q) => q.serialID },
      { header: 'QR ID', value: (q, viewer) => qrID(q.qrID, viewer), width: 2 },
      { header: 'Campaign Code', value: (q) => q.code },
      { header: 'Product', value: (q) => q.product, width: 1.3 },
      {
        header: 'Reward (INR)',
        format: 'amount',
        value: (q) => q.reward,
        total: true,
      },
      { header: 'State', value: (q) => q.state },
      {
        header: 'Active',
        value: (q) => (q.active ? 'Yes' : 'No'),
        width: 0.7,
      },
      {
        header: 'Created (IST)',
        format: 'date',
        value: (q) => q.createdAt,
        width: 1.4,
      },
      {
        header: 'Scanned At (IST)',
        format: 'date',
        value: (q) => q.scannedAt,
        width: 1.4,
      },
      { header: 'City', value: (q) => q.city },
    ],
    'Every code of the selected campaigns as it is now. Follows the campaign, product and cashback filters.',
  ),
  lifecycle: table(
    'QR lifecycle by campaign',
    ({ selection }) => campaignRows(selection),
    byId,
    [
      { header: 'Campaign Code', value: (c) => c.code, width: 1.2 },
      { header: 'Product', value: (c) => c.product, width: 1.4 },
      {
        header: 'Generated',
        format: 'count',
        value: (c) => c.generated,
        total: true,
      },
      {
        header: 'Scanned',
        format: 'count',
        value: (c) => c.scanned,
        total: true,
      },
      {
        header: 'Unscanned',
        format: 'count',
        value: (c) => c.generated - c.scanned,
        total: true,
      },
      { header: 'On Hold', format: 'count', value: (c) => c.held, total: true },
      {
        header: 'Disabled',
        format: 'count',
        value: (c) => c.disabled,
        total: true,
      },
      {
        header: 'Available',
        format: 'count',
        value: (c) => c.generated - c.scanned - c.held - c.disabled,
        total: true,
      },
      {
        header: 'Of Which Hold Expired',
        format: 'count',
        value: (c) => c.holdExpired,
        total: true,
      },
      { header: 'Scan Rate (%)', format: 'percent', value: (c) => c.scanRate },
    ],
  ),
  transactions: table(
    'Transaction history',
    ({ selection }) => selection.txns,
    byId,
    txnColumns,
  ),
  exceptions: table(
    'Payment exceptions',
    ({ selection }) => selection.txns.filter((t) => t.outcome !== 'successful'),
    byId,
    txnColumns,
    'Pending, rejected and failed transactions.',
  ),
  outcomes: table(
    'Success and failure by payment mode',
    ({ selection }) => modeRows(selection.txns),
    byIndex,
    [
      {
        header: 'Payment Mode',
        value: (m) => m.mode?.toUpperCase() ?? 'Not recorded',
      },
      {
        header: 'Transactions',
        format: 'count',
        value: (m) => m.total,
        total: true,
      },
      {
        header: 'Successful',
        format: 'count',
        value: (m) => m.successful,
        total: true,
      },
      {
        header: 'Pending',
        format: 'count',
        value: (m) => m.pending,
        total: true,
      },
      {
        header: 'Rejected',
        format: 'count',
        value: (m) => m.rejected,
        total: true,
      },
      {
        header: 'Failed',
        format: 'count',
        value: (m) => m.failed,
        total: true,
      },
      {
        header: 'Success Rate (%)',
        format: 'percent',
        value: (m) => m.successRate,
      },
      {
        header: 'Paid Out (INR)',
        format: 'amount',
        value: (m) => m.paid,
        total: true,
      },
    ],
    'Success rate leaves out pending transactions.',
  ),
  payouts: table(
    'Payouts to customers',
    ({ selection }) => selection.txns.filter((t) => t.outcome === 'successful'),
    byId,
    txnColumns,
  ),
  ledger: table(
    'Wallet ledger',
    ({ selection }) => selection.ledger,
    byId,
    [
      {
        header: 'Date & Time (IST)',
        format: 'date',
        value: (e) => e.at,
        width: 1.3,
      },
      { header: 'Entry', value: (e) => e.type, width: 1.4 },
      { header: 'Reference', value: (e) => e.reference, width: 2 },
      { header: 'Campaign Code', value: (e) => e.code },
      {
        header: 'Credit (INR)',
        format: 'amount',
        value: (e) => e.credit || null,
        total: true,
      },
      {
        header: 'Debit (INR)',
        format: 'amount',
        value: (e) => e.debit || null,
        total: true,
      },
    ],
    'Rebuilt from campaigns, payouts and approved top-ups. Balance changes made without such a record can’t be listed. Refunds carry the time the transaction was last updated.',
  ),
  charges: table(
    'Platform charges and GST',
    ({ selection }) =>
      campaignRows(selection).map((c) => ({
        ...c,
        payoutCharges: sumOf(
          selection.ledger.filter((e) => e.campaignId === c.id),
          (e) => (/charge/i.test(e.type) ? e.debit - e.credit : 0),
        ),
      })),
    byId,
    [
      { header: 'Campaign Code', value: (c) => c.code, width: 1.2 },
      { header: 'Product', value: (c) => c.product, width: 1.4 },
      {
        header: 'Created (IST)',
        format: 'date',
        value: (c) => c.createdAt,
        width: 1.4,
      },
      {
        header: 'QR Codes',
        format: 'count',
        value: (c) => c.generated,
        total: true,
      },
      {
        header: 'Platform Fee (INR)',
        format: 'amount',
        value: (c) => c.fee,
        total: true,
      },
      {
        header: 'GST (INR)',
        format: 'amount',
        value: (c) => c.gst,
        total: true,
      },
      {
        header: 'Payout Charges* (INR)',
        format: 'amount',
        value: (c) => c.payoutCharges,
        total: true,
      },
    ],
    '* Follows every filter, less refunds. Fee and GST are what each selected campaign was charged when it was created.',
  ),
  cities: table(
    'Performance by city',
    ({ selection }) => placeRows(selection.txns, 'city'),
    byIndex,
    placeColumns('City'),
  ),
  states: table(
    'Performance by state',
    ({ selection }) => placeRows(selection.txns, 'state'),
    byIndex,
    placeColumns('State'),
  ),
  regions: table(
    'Performance by region',
    ({ selection }) => placeRows(selection.txns, 'region'),
    byIndex,
    placeColumns('Region'),
  ),
  trend: table(
    'Trend over time',
    ({ selection: { txns, from, to }, interval }) =>
      trendOf(txns, interval ?? defaultInterval(txns, from, to), from, to),
    (row) => row.from,
    [
      { header: 'From', value: (t) => t.from },
      { header: 'To', value: (t) => t.to },
      {
        header: 'Transactions',
        format: 'count',
        value: (t) => t.transactions,
        total: true,
      },
      {
        header: 'Successful',
        format: 'count',
        value: (t) => t.successful,
        total: true,
      },
      {
        header: 'Unique Customers',
        format: 'count',
        value: (t) => t.customers,
      },
      {
        header: 'Paid Out (INR)',
        format: 'amount',
        value: (t) => t.paid,
        total: true,
      },
    ],
  ),
};

export type ReportKey = keyof typeof REPORTS;

export const REPORT_GROUPS: Record<
  string,
  { title: string; reports: ReportKey[] }
> = {
  business: { title: 'Business summary', reports: ['summary', 'checks'] },
  campaign: {
    title: 'Campaign and product',
    reports: ['campaigns', 'rewards', 'products'],
  },
  customer: { title: 'Customer', reports: ['customers', 'scans', 'retention'] },
  qr: { title: 'QR codes', reports: ['lifecycle', 'qrs'] },
  payment: {
    title: 'Transaction and payment',
    reports: ['transactions', 'exceptions', 'outcomes'],
  },
  finance: {
    title: 'Financial and wallet',
    reports: ['payouts', 'ledger', 'charges'],
  },
  location: {
    title: 'Location and time',
    reports: ['cities', 'states', 'regions', 'trend'],
  },
};

/** The reports in a file: the summary and its checks always come first. */
export function reportsIn(report: string): {
  title: string;
  keys: ReportKey[];
} {
  if (report === 'all') {
    return {
      title: 'Full consolidated report',
      keys: Object.values(REPORT_GROUPS).flatMap((group) => group.reports),
    };
  }
  const group = REPORT_GROUPS[report];
  if (group) return { title: group.title, keys: group.reports };
  return { title: REPORTS[report].title, keys: [report as ReportKey] };
}
