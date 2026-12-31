export enum PayoutStatus {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  REJECTED = 'REJECTED',
  PAID = 'PAID',
}

/** The money reached the customer. */
export const PAID_STATUSES: string[] = [PayoutStatus.SUCCESS, PayoutStatus.PAID];

/** The payout failed and was refunded. 'FAILED' only exists on old records. */
export const FAILED_STATUSES: string[] = [PayoutStatus.REJECTED, 'FAILED'];
