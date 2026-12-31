/**
 * The state of a QR code, in one place so that every screen counts alike.
 * See METRICS.md for the definitions.
 */
/** `activeOrders`: the campaigns that are switched on. */
export const qrStateFields = (activeOrders: unknown[], now = new Date()) => ({
  $project: {
    order: 1,
    amount: { $ifNull: ['$amount', 0] },
    used: { $eq: ['$isUsed', true] },
    // A code can't be redeemed if it or its campaign is switched off
    inactive: {
      $or: [
        { $eq: ['$isActive', false] },
        { $not: [{ $in: ['$order', activeOrders] }] },
      ],
    },
    holdStarted: { $eq: ['$inProgress', true] },
    holdValid: { $gt: ['$expiresAt', now] },
  },
});

const one = (condition: any) => ({ $sum: { $cond: [condition, 1, 0] } });
const unused = { $not: ['$used'] };
const enabled = { $not: ['$inactive'] };

/** Accumulators for a $group after qrStateFields(). */
export const QR_STATE_TOTALS = {
  totalQRs: { $sum: 1 },
  inactiveQRs: one('$inactive'),
  scannedQRs: one('$used'),
  disabledQRs: one({ $and: [unused, '$inactive'] }),
  heldQRs: one({ $and: [unused, enabled, '$holdStarted', '$holdValid'] }),
  expiredQRs: one({
    $and: [unused, enabled, '$holdStarted', { $not: ['$holdValid'] }],
  }),
  totalAmount: { $sum: '$amount' },
  scannedAmount: { $sum: { $cond: ['$used', '$amount', 0] } },
  /** Unscanned, and can't be paid as things are now */
  disabledAmount: {
    $sum: { $cond: [{ $and: [unused, '$inactive'] }, '$amount', 0] },
  },
};

/** The same rules for one QR code. */
export function qrState(
  qr: {
    isUsed?: boolean;
    isActive?: boolean;
    inProgress?: boolean;
    expiresAt?: Date;
  },
  campaignActive: boolean,
  now = new Date(),
) {
  if (qr.isUsed) return 'Scanned';
  if (qr.isActive === false || !campaignActive) return 'Disabled';
  if (!qr.inProgress) return 'Available';
  return qr.expiresAt > now ? 'On hold' : 'Hold expired';
}
