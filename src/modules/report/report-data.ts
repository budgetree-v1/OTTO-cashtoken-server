import { INDIAN_MOBILE_REGEX } from 'src/core/security/security.utils';

export const INTERVALS = ['day', 'week', 'month'] as const;
export type Interval = (typeof INTERVALS)[number];

export const OUTCOMES = [
  'successful',
  'pending',
  'rejected',
  'failed',
] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** A payout attempt with everything a report can group it by. */
export interface Txn {
  id: string;
  transactionID: string;
  qrID: string;
  serialID: string | null;
  campaignId: string | null;
  code: string | null;
  product: string | null;
  rewardType: 'fixed' | 'random' | null;
  name: string | null;
  email: string | null;
  /** Ten digits, or null when the record has no valid mobile */
  mobile: string | null;
  amount: number;
  charge: number;
  mode: string | null;
  outcome: Outcome;
  at: Date;
  /** Last change: for a failed payout, when it was refunded */
  updatedAt: Date;
  city: string | null;
  state: string | null;
  region: string | null;
  remarks: string | null;
}

export interface Campaign {
  id: string;
  /** Old campaigns have none */
  code: string | null;
  product: string | null;
  rewardType: 'fixed' | 'random';
  active: boolean;
  createdAt: Date;
  /** Reward value of every code */
  budget: number;
  /** Reward value of the scanned codes */
  used: number;
  /** Part of the budget on unscanned codes that are switched off */
  switchedOff: number;
  /** Most the rewards were allowed to come to, for random campaigns */
  approvedBudget: number | null;
  fee: number;
  gst: number;
  generated: number;
  inactive: number;
  scanned: number;
  disabled: number;
  held: number;
  holdExpired: number;
}

export interface LedgerEntry {
  id: string;
  at: Date;
  type: string;
  reference: string | null;
  campaignId: string | null;
  code: string | null;
  credit: number;
  debit: number;
}

/** What the filters selected. Every report is worked out from this. */
export interface Selection {
  campaigns: Campaign[];
  txns: Txn[];
  /** The same campaigns' transactions whatever the other filters say */
  campaignTxns: Txn[];
  /** Mobile → first transaction ever, over all campaigns */
  firstSeen: Map<string, Date>;
  ledger: LedgerEntry[];
  walletBalance: number;
  from?: string;
  to?: string;
}

export const round = (value: number) => Math.round(value * 100) / 100;
export const sumOf = <T>(rows: T[], value: (row: T) => number) =>
  round(rows.reduce((total, row) => total + (value(row) || 0), 0));
export const percent = (part: number, whole: number) =>
  whole > 0 ? round((part / whole) * 100) : 0;

export function groupBy<T, K>(rows: T[], keyOf: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

export const isPaid = (txn: Txn) => txn.outcome === 'successful';
export const paidOf = (txns: Txn[]) =>
  sumOf(txns, (txn) => (isPaid(txn) ? txn.amount : 0));
export const validMobile = (mobile: string) =>
  INDIAN_MOBILE_REGEX.test(mobile) ? mobile : null;
export const customersOf = (txns: Txn[]) =>
  new Set(txns.map((txn) => txn.mobile).filter(Boolean)).size;

/** Counts of each outcome. The success rate leaves out pending payouts. */
export function outcomesOf(txns: Txn[]) {
  const count = (outcome: Outcome) =>
    txns.filter((txn) => txn.outcome === outcome).length;
  const successful = count('successful');
  const rejected = count('rejected');
  const failed = count('failed');
  return {
    total: txns.length,
    successful,
    pending: count('pending'),
    rejected,
    failed,
    successRate: percent(successful, successful + rejected + failed),
  };
}

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;

/** Reads as Indian time through the getUTC… methods. */
const inIndia = (at: Date) => new Date(new Date(at).getTime() + IST);
export const dayOf = (at: Date) => inIndia(at).toISOString().slice(0, 10);
export const hourOf = (at: Date) => inIndia(at).getUTCHours();
/** 0 is Monday */
export const weekdayOf = (at: Date) => (inIndia(at).getUTCDay() + 6) % 7;

const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

/** First day of the day, week (from Monday) or month a day is in. */
export function periodStart(day: string, interval: Interval) {
  if (interval === 'month') return `${day.slice(0, 7)}-01`;
  if (interval === 'week') {
    return addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
  }
  return day;
}

export function periodEnd(start: string, interval: Interval) {
  if (interval === 'month') {
    return addDays(periodStart(addDays(start, 31), 'month'), -1);
  }
  return interval === 'week' ? addDays(start, 6) : start;
}

/** Days up to three months, weeks up to a year and a half, else months. */
export function defaultInterval(
  txns: Txn[],
  from?: string,
  to?: string,
): Interval {
  if (!txns.length) return 'day';
  const { first, last } = span(txns, from, to);
  const days = (Date.parse(last) - Date.parse(first)) / DAY;
  return days <= 92 ? 'day' : days <= 550 ? 'week' : 'month';
}

const YEAR = 366 * DAY;

/** The chosen days, but no more than a year outside the transactions. */
function span(txns: Txn[], from?: string, to?: string) {
  let min = Infinity;
  let max = -Infinity;
  for (const { at } of txns) {
    min = Math.min(min, new Date(at).getTime());
    max = Math.max(max, new Date(at).getTime());
  }
  const earliest = dayOf(new Date(from ? min - YEAR : min));
  const latest = dayOf(new Date(to ? max + YEAR : max));
  return {
    first: from > earliest ? from : earliest,
    last: to < latest ? to : latest,
  };
}

/** One row per period from the first to the last, quiet ones included. */
export function trendOf(
  txns: Txn[],
  interval: Interval,
  from?: string,
  to?: string,
) {
  if (!txns.length) return [];
  const { first, last } = span(txns, from, to);
  const groups = groupBy(txns, (txn) => periodStart(dayOf(txn.at), interval));
  const rows = [];
  for (
    let start = periodStart(first, interval);
    start <= last;
    start = addDays(periodEnd(start, interval), 1)
  ) {
    const own = groups.get(start) ?? [];
    const end = periodEnd(start, interval);
    rows.push({
      from: start < first ? first : start,
      to: end > last ? last : end,
      transactions: own.length,
      successful: own.filter(isPaid).length,
      customers: customersOf(own),
      paid: paidOf(own),
    });
  }
  return rows;
}

/**
 * Per month: customers, how many had never scanned before that month, and how
 * many of the previous month's customers came back.
 */
export function retentionOf({ txns, firstSeen, from, to }: Selection) {
  const byMonth = groupBy(
    txns.filter((txn) => txn.mobile),
    (txn) => dayOf(txn.at).slice(0, 7),
  );
  let previous: Set<string> | null = null;
  return trendOf(txns, 'month', from, to).map((period) => {
    const month = period.from.slice(0, 7);
    const own = new Set((byMonth.get(month) ?? []).map((txn) => txn.mobile));
    const isNew = [...own].filter(
      (mobile) => dayOf(firstSeen.get(mobile)).slice(0, 7) === month,
    ).length;
    const back = previous && [...previous].filter((m) => own.has(m)).length;
    const row = {
      month,
      from: period.from,
      to: period.to,
      customers: own.size,
      newCustomers: isNew,
      returning: own.size - isNew,
      retained: back,
      /** null: there was nobody to come back */
      retentionRate: previous?.size ? percent(back, previous.size) : null,
    };
    previous = own;
    return row;
  });
}

/** One row per customer, most recent first. Only within the selection. */
export function customerRows({ txns, firstSeen }: Selection) {
  const byMobile = groupBy(
    txns.filter((txn) => txn.mobile),
    (txn) => txn.mobile,
  );
  return [...byMobile].map(([mobile, newestFirst]) => {
    const codes = new Map(newestFirst.map((txn) => [txn.qrID, txn.amount]));
    const unique = (values: (string | null)[]) => [
      ...new Set(values.filter(Boolean)),
    ];
    return {
      id: newestFirst[0].id,
      name: newestFirst.find((txn) => txn.name)?.name ?? null,
      email: newestFirst.find((txn) => txn.email)?.email ?? null,
      mobile,
      scans: codes.size,
      transactions: newestFirst.length,
      scannedValue: sumOf([...codes.values()], (amount) => amount),
      paid: paidOf(newestFirst),
      cities: unique(newestFirst.map((txn) => txn.city)),
      campaigns: unique(newestFirst.map((txn) => txn.code)),
      firstEver: firstSeen.get(mobile),
      lastAt: newestFirst[0].at,
    };
  });
}

export function campaignRows({ campaigns, txns, campaignTxns }: Selection) {
  const selected = groupBy(txns, (txn) => txn.campaignId);
  const all = groupBy(campaignTxns, (txn) => txn.campaignId);
  return campaigns.map((campaign) => {
    const own = selected.get(campaign.id) ?? [];
    const lifetime = all.get(campaign.id) ?? [];
    return {
      ...campaign,
      remaining: round(campaign.budget - campaign.used),
      scanRate: percent(campaign.scanned, campaign.generated),
      transactions: own.length,
      customers: customersOf(own),
      paid: paidOf(own),
      /** Lifetime: rewards and payout charges, plus the campaign's own fees */
      spend: round(
        sumOf(lifetime, (txn) =>
          txn.outcome === 'rejected' || txn.outcome === 'failed'
            ? 0
            : txn.amount + txn.charge,
        ) +
          campaign.fee +
          campaign.gst,
      ),
    };
  });
}

export function productRows(selection: Selection) {
  const groups = groupBy(campaignRows(selection), (row) => row.product);
  const txns = groupBy(selection.txns, (txn) => txn.product);
  return [...groups]
    .map(([product, rows]) => {
      const generated = sumOf(rows, (row) => row.generated);
      const scanned = sumOf(rows, (row) => row.scanned);
      const own = txns.get(product) ?? [];
      return {
        product,
        campaigns: rows.length,
        generated,
        scanned,
        scanRate: percent(scanned, generated),
        budget: sumOf(rows, (row) => row.budget),
        transactions: own.length,
        customers: customersOf(own),
        paid: paidOf(own),
      };
    })
    .sort((a, b) => b.transactions - a.transactions);
}

/** Transactions by city, state or region. null is an unknown place. */
export function placeRows(txns: Txn[], by: 'city' | 'state' | 'region') {
  return [...groupBy(txns, (txn) => txn[by])]
    .map(([place, own]) => ({
      place,
      state: own[0].state,
      region: own[0].region,
      transactions: own.length,
      successful: own.filter(isPaid).length,
      customers: customersOf(own),
      paid: paidOf(own),
      share: percent(own.length, txns.length),
    }))
    .sort(
      (a, b) =>
        Number(a.place === null) - Number(b.place === null) ||
        b.transactions - a.transactions,
    );
}

export function modeRows(txns: Txn[]) {
  return [...groupBy(txns, (txn) => txn.mode)].map(([mode, own]) => ({
    mode,
    ...outcomesOf(own),
    paid: paidOf(own),
  }));
}

export function financeOf({
  campaigns,
  txns,
  ledger,
  walletBalance,
}: Selection) {
  const debits = (type: string) =>
    sumOf(ledger, (entry) => (entry.type === type ? entry.debit : 0));
  const credits = (type: string) =>
    sumOf(ledger, (entry) => (entry.type === type ? entry.credit : 0));
  const rewardValue = sumOf(campaigns, (campaign) => campaign.budget);
  const used = sumOf(campaigns, (campaign) => campaign.used);
  const amount = (outcome: Outcome) =>
    sumOf(txns, (txn) => (txn.outcome === outcome ? txn.amount : 0));
  return {
    rewardValue,
    scannedValue: used,
    unusedRewards: round(rewardValue - used),
    /** The part of it that can't be claimed as things are now */
    switchedOffRewards: sumOf(campaigns, (campaign) => campaign.switchedOff),
    paid: amount('successful'),
    pending: amount('pending'),
    platformFee: debits(LEDGER.fee),
    gst: debits(LEDGER.gst),
    payoutCharges: round(debits(LEDGER.charge) - credits(LEDGER.chargeRefund)),
    credits: sumOf(ledger, (entry) => entry.credit),
    debits: sumOf(ledger, (entry) => entry.debit),
    walletBalance,
  };
}

export const LEDGER = {
  topUp: 'Wallet top-up',
  fee: 'Platform fee',
  gst: 'GST on platform fee',
  payout: 'Reward payout',
  charge: 'Payout charge',
  refund: 'Payout refund',
  chargeRefund: 'Payout charge refund',
};

export function qrTotals(campaigns: Campaign[]) {
  const total = (
    key:
      | 'generated'
      | 'inactive'
      | 'scanned'
      | 'disabled'
      | 'held'
      | 'holdExpired',
  ) => sumOf(campaigns, (campaign) => campaign[key]);
  const generated = total('generated');
  const scanned = total('scanned');
  return {
    generated,
    active: generated - total('inactive'),
    inactive: total('inactive'),
    scanned,
    unscanned: generated - scanned,
    disabled: total('disabled'),
    onHold: total('held'),
    /** The hold lapsed, so the code can be scanned again */
    holdExpired: total('holdExpired'),
    available: generated - scanned - total('disabled') - total('held'),
    scanRate: percent(scanned, generated),
  };
}

/** Totals reached by two routes. A mismatch is shown, never hidden. */
export function checksOf(selection: Selection) {
  const { txns, campaigns } = selection;
  const qr = qrTotals(campaigns);
  const outcomes = outcomesOf(txns);
  const finance = financeOf(selection);
  const customers = customerRows(selection);
  const noMobile = txns.filter((txn) => !txn.mobile);
  const check = (name: string, total: number, parts: number) => ({
    name,
    total: round(total),
    parts: round(parts),
    ok: round(total) === round(parts),
  });
  return [
    check(
      'QR codes = scanned + on hold + disabled + available',
      qr.generated,
      qr.scanned + qr.onHold + qr.disabled + qr.available,
    ),
    check(
      'Transactions = successful + pending + rejected + failed',
      outcomes.total,
      outcomes.successful +
        outcomes.pending +
        outcomes.rejected +
        outcomes.failed,
    ),
    check(
      'Transactions = all cities + unknown location',
      outcomes.total,
      sumOf(placeRows(txns, 'city'), (row) => row.transactions),
    ),
    check(
      'Transactions = all customers + without a valid mobile',
      outcomes.total,
      sumOf(customers, (row) => row.transactions) + noMobile.length,
    ),
    check(
      'Paid out = all customers + without a valid mobile',
      finance.paid,
      sumOf(customers, (row) => row.paid) + paidOf(noMobile),
    ),
  ];
}
