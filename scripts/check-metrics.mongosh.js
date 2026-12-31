// Read-only: prints the Dashboard totals straight from the records, so they can
// be compared with the screen. Definitions are in METRICS.md.
//   mongosh "<MONGO_URI>" scripts/check-metrics.mongosh.js

const one = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });
const used = { $eq: ['$isUsed', true] };

const campaigns = db.orders.countDocuments();
const orderIds = db.orders.distinct('_id');
const activeOrders = db.orders.distinct('_id', { isActive: { $ne: false } });
// A code is off when it or its campaign is off
const off = {
  $or: [
    { $eq: ['$isActive', false] },
    { $not: [{ $in: ['$order', activeOrders] }] },
  ],
};
const unscannedValue = { $sum: { $cond: [used, 0, '$amount'] } };

const [qr = {}] = db.qrs
  .aggregate([
    { $match: { order: { $in: orderIds } } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        inactive: one(off),
        scanned: one(used),
        unscanned: one({ $not: [used] }),
        value: { $sum: '$amount' },
        scannedValue: { $sum: { $cond: [used, '$amount', 0] } },
        switchedOffValue: {
          $sum: { $cond: [{ $and: [{ $not: [used] }, off] }, '$amount', 0] },
        },
      },
    },
  ])
  .toArray();

const statuses = db.transactions
  .aggregate([
    {
      $group: {
        _id: '$payoutStatus',
        count: { $sum: 1 },
        amount: { $sum: '$amount' },
      },
    },
  ])
  .toArray();
const paid = statuses.filter((row) => ['SUCCESS', 'PAID'].includes(row._id));
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

print('--- Compare with the Dashboard ---');
printjson({
  campaigns,
  qrCodes: {
    total: qr.total ?? 0,
    active: (qr.total ?? 0) - (qr.inactive ?? 0),
    inactive: qr.inactive ?? 0,
    scanned: qr.scanned ?? 0,
    unscanned: qr.unscanned ?? 0,
    scanRate: qr.total ? `${((qr.scanned / qr.total) * 100).toFixed(2)}%` : 'none',
    scannedValue: qr.scannedValue ?? 0,
    unscannedValue: (qr.value ?? 0) - (qr.scannedValue ?? 0),
    ofWhichSwitchedOff: qr.switchedOffValue ?? 0,
  },
  transactions: {
    total: sum(statuses, 'count'),
    byStatus: statuses,
    paidOut: sum(paid, 'amount'),
  },
});

// Where the unscanned value comes from. A campaign amount that was edited later
// does not change the codes that were already made.
const byCampaign = db.qrs
  .aggregate([
    { $match: { isUsed: { $ne: true } } },
    {
      $group: {
        _id: '$order',
        unscanned: { $sum: 1 },
        unscannedValue,
        lowest: { $min: '$amount' },
        highest: { $max: '$amount' },
      },
    },
    { $sort: { unscannedValue: -1 } },
    {
      $lookup: {
        from: 'orders',
        localField: '_id',
        foreignField: '_id',
        as: 'order',
      },
    },
  ])
  .toArray()
  .map(({ order: [order], _id, ...row }) => ({
    campaign: order?.orderId ?? `none (${_id})`,
    active: order ? order.isActive !== false : null,
    rewardType: order?.rewardType ?? 'fixed',
    campaignAmount: order?.baseAmount ?? null,
    ...row,
  }));

print('--- Unscanned value by campaign, largest first ---');
printjson(byCampaign.slice(0, 20));
print('--- Fixed campaigns whose codes pay something else than the campaign says ---');
printjson(
  byCampaign.filter(
    (row) =>
      row.rewardType === 'fixed' &&
      row.campaignAmount !== null &&
      (row.lowest !== row.campaignAmount || row.highest !== row.campaignAmount),
  ),
);

// A scanned code should have a paid or pending transaction. The rest explain
// why the scanned value and the amount paid out can differ.
const live = db.transactions.distinct('qrID', {
  payoutStatus: { $in: ['SUCCESS', 'PAID', 'PENDING'] },
});
const twice = db.transactions
  .aggregate([
    { $match: { payoutStatus: { $in: ['SUCCESS', 'PAID'] } } },
    { $group: { _id: '$qrID', payouts: { $sum: 1 } } },
    { $match: { payouts: { $gt: 1 } } },
    { $count: 'codes' },
  ])
  .toArray();

print('--- Records to look into (0 is expected) ---');
const known = ['SUCCESS', 'PAID', 'PENDING', 'REJECTED', 'FAILED'];
printjson({
  transactionsWithUnknownStatus: sum(
    statuses.filter((row) => !known.includes(row._id)),
    'count',
  ),
  scannedCodesWithoutPaidOrPendingTransaction: db.qrs.countDocuments({
    isUsed: true,
    qrID: { $nin: live },
  }),
  unscannedCodesWithPaidOrPendingTransaction: db.qrs.countDocuments({
    isUsed: { $ne: true },
    qrID: { $in: live },
  }),
  codesPaidMoreThanOnce: twice[0]?.codes ?? 0,
  codesWithoutCampaign: db.qrs.countDocuments({
    order: { $nin: orderIds },
  }),
});
