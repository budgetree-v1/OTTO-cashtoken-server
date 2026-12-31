/**
 * Compares the running finance counters with the QR codes and transactions
 * they summarize, and optionally corrects them.
 *
 *   mongosh "<connection string>" scripts/rebuild-finance.mongosh.js
 *   mongosh "<connection string>" --eval "var APPLY = true" scripts/rebuild-finance.mongosh.js
 *
 * Without APPLY it only reads. Deploy the payout fix first, and apply while no
 * payouts are being started: one that lands in between would be miscounted.
 */
const apply = typeof APPLY !== 'undefined' && APPLY === true;
const FAILED = ['REJECTED', 'FAILED'];
const round = (n) => Math.round(n * 100) / 100;

let drifted = 0;
db.finances.find().forEach((finance) => {
  const qrs = db.qrs
    .find({ order: finance.order }, { qrID: 1, amount: 1, isUsed: 1 })
    .toArray();
  if (qrs.length === 0) return; // codes not generated yet

  const sum = (rows) => round(rows.reduce((t, q) => t + (q.amount || 0), 0));
  const scanned = qrs.filter((q) => q.isUsed);
  const unscanned = qrs.filter((q) => !q.isUsed);
  const [charges] = db.transactions
    .aggregate([
      {
        $match: {
          qrID: { $in: scanned.map((q) => q.qrID) },
          payoutStatus: { $nin: FAILED },
        },
      },
      { $group: { _id: null, total: { $sum: '$transactionCharge' } } },
    ])
    .toArray();

  const actual = {
    totalScannedQrs: scanned.length,
    totalScannedQrsAmount: sum(scanned),
    totalUnScannedQrs: unscanned.length,
    totalUnScannedQrsAmount: sum(unscanned),
    totalTransactionCharges: round(charges?.total ?? 0),
  };
  const wrong = Object.keys(actual).filter(
    (k) => Math.abs((finance[k] || 0) - actual[k]) > 0.005,
  );
  if (wrong.length === 0) return;

  drifted++;
  print(`Campaign ${finance.order}:`);
  wrong.forEach((k) => print(`  ${k}: ${finance[k]} -> ${actual[k]}`));
  if (apply) db.finances.updateOne({ _id: finance._id }, { $set: actual });
});
print(
  `${drifted} campaign(s) with wrong counters${apply ? ', corrected' : ''}.`,
);
