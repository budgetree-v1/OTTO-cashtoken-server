import { randomInt } from 'crypto';
import { CustomHttpException } from 'src/core/exceptions';

export enum RewardType {
  FIXED = 'fixed',
  RANDOM = 'random',
}

/** One line of a random campaign: a value (min = max) or a range of values. */
export interface RewardShare {
  min: number;
  max: number;
  percentage: number;
}

export interface PlannedShare extends RewardShare {
  /** QR codes that get a reward from this line */
  quantity: number;
}

export interface RewardPlan {
  shares: PlannedShare[];
  /** The least and the most all rewards together can come to */
  minTotal: number;
  maxTotal: number;
}

const label = ({ min, max }: RewardShare) =>
  min === max ? `₹${min}` : `₹${min}–₹${max}`;

const total = (shares: PlannedShare[], bound: 'min' | 'max') =>
  shares.reduce((sum, share) => sum + share[bound] * share.quantity, 0);

/**
 * Turns percentages into whole QR counts that add up to exactly `quantity`.
 * A line with 0% gets no codes. A line that asks for some but would get none
 * is rejected, and so is any plan that could break the per-QR maximum or the budget,
 * whichever amounts are drawn from its ranges.
 */
export function planRewards(
  shares: RewardShare[],
  quantity: number,
  maxPerQr: number,
  budget: number,
): RewardPlan {
  const reject = (message: string): never => {
    throw new CustomHttpException(message);
  };

  const sorted = [...shares].sort((a, b) => a.min - b.min);
  sorted.forEach((share, i) => {
    if (share.max < share.min) {
      reject(`${label(share)}: the range ends before it starts`);
    }
    if (share.max > maxPerQr) {
      reject(`${label(share)} is above the maximum of ₹${maxPerQr} per QR`);
    }
    if (i > 0 && share.min <= sorted[i - 1].max) {
      reject(`${label(sorted[i - 1])} and ${label(share)} overlap`);
    }
  });

  // Hundredths of a percent, so that 33.33 + 33.33 + 33.34 is exactly 100
  const points = shares.map((share) => Math.round(share.percentage * 100));
  const sum = points.reduce((a, b) => a + b, 0);
  if (sum !== 10000) reject(`Percentages add up to ${sum / 100}%, not 100%`);

  // Round down, then give the codes left over to the largest remainders
  const counts = points.map((p) => Math.floor((p * quantity) / 10000));
  const left = quantity - counts.reduce((a, b) => a + b, 0);
  points
    .map((p, i) => ({ i, remainder: (p * quantity) % 10000 }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i)
    .slice(0, left)
    .forEach(({ i }) => counts[i]++);
  counts.forEach((count, i) => {
    if (count === 0 && points[i] > 0) {
      reject(
        `${label(shares[i])}: ${shares[i].percentage}% of ${quantity} QR codes is less than one code. Use a higher percentage, 0%, or more QR codes`,
      );
    }
  });

  const planned = shares.map(({ min, max, percentage }, i) => ({
    min,
    max,
    percentage,
    quantity: counts[i],
  }));
  const plan = {
    shares: planned,
    minTotal: total(planned, 'min'),
    maxTotal: total(planned, 'max'),
  };
  if (plan.maxTotal > budget) {
    reject(
      `These rewards can come to ₹${plan.maxTotal}, which is over the reward budget of ₹${budget}`,
    );
  }
  return plan;
}

/** One reward for every QR code, in unpredictable order. */
export function drawRewards(shares: PlannedShare[]): number[] {
  const amounts = shares.flatMap(({ min, max, quantity }) =>
    Array.from({ length: quantity }, () => randomInt(min, max + 1)),
  );
  for (let i = amounts.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [amounts[i], amounts[j]] = [amounts[j], amounts[i]];
  }
  return amounts;
}
