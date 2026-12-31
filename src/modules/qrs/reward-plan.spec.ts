import { drawRewards, planRewards } from './reward-plan';

const at = (min: number, percentage: number, max = min) => ({
  min,
  max,
  percentage,
});
const EXAMPLE = [
  at(10, 50),
  at(50, 25),
  at(100, 15),
  at(250, 7),
  at(500, 2),
  at(650, 1),
];
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

it("allocates the client's example: 100 codes, ₹6,650", () => {
  const plan = planRewards(EXAMPLE, 100, 650, 6650);
  expect(plan.shares.map((s) => s.quantity)).toEqual([50, 25, 15, 7, 2, 1]);
  expect([plan.minTotal, plan.maxTotal]).toEqual([6650, 6650]);
  const amounts = drawRewards(plan.shares);
  expect(amounts).toHaveLength(100);
  expect(sum(amounts)).toBe(6650);
  expect(amounts.filter((a) => a === 650)).toHaveLength(1);
});

it('rejects the ₹1,000 budget for that example', () => {
  expect(() => planRewards(EXAMPLE, 100, 650, 1000)).toThrow(
    'over the reward budget',
  );
});

it('always allocates the exact quantity', () => {
  const thirds = [at(1, 33.33), at(2, 33.33), at(3, 33.34)];
  for (const quantity of [3, 7, 10, 99, 101, 9999, 100000]) {
    const plan = planRewards(thirds, quantity, 3, 1e9);
    expect(sum(plan.shares.map((s) => s.quantity))).toBe(quantity);
  }
});

it("allocates the QA report's example: 10,000 codes in ten ranges", () => {
  const percentages = [5, 5, 10, 10, 15, 15, 20, 20, 0, 0];
  const ranges = percentages.map((p, i) => at(i * 5 + 1, p, i * 5 + 5));
  const plan = planRewards(ranges, 10_000, 100, 275_000);
  expect(plan.shares.map((s) => s.quantity)).toEqual([
    500, 500, 1000, 1000, 1500, 1500, 2000, 2000, 0, 0,
  ]);
  expect([plan.minTotal, plan.maxTotal]).toEqual([235_000, 275_000]);
  const amounts = drawRewards(plan.shares);
  expect(amounts).toHaveLength(10_000);
  expect(amounts.filter((a) => a > 40)).toHaveLength(0);
  expect(amounts.filter((a) => a <= 5)).toHaveLength(500);
  // Mixed, not one range after the other
  expect(new Set(amounts.slice(0, 200).map((a) => Math.ceil(a / 5))).size).toBeGreaterThan(3);
  expect(() => planRewards(ranges, 10_000, 100, 274_999)).toThrow('budget');
});

it('rejects a share too small for a single code', () => {
  expect(() => planRewards([at(1, 99), at(2, 1)], 10, 5, 1e9)).toThrow(
    'less than one code',
  );
});

it('draws whole rupees inside the ranges, within the budget', () => {
  const ranges = [at(1, 50, 5), at(6, 30, 10), at(11, 20, 25)];
  const plan = planRewards(ranges, 1000, 25, 10500);
  expect(plan.maxTotal).toBe(500 * 5 + 300 * 10 + 200 * 25);
  const amounts = drawRewards(plan.shares);
  expect(amounts.every((a) => Number.isInteger(a) && a >= 1 && a <= 25)).toBe(
    true,
  );
  expect(amounts.filter((a) => a >= 6 && a <= 10)).toHaveLength(300);
  expect(new Set(amounts).size).toBe(25);
  // One rupee less, and an unlucky draw could go over
  expect(() => planRewards(ranges, 1000, 25, 10499)).toThrow('budget');
});

it.each([
  ['99%', [at(1, 50), at(2, 49)], '99%, not 100%'],
  ['101%', [at(1, 50), at(2, 51)], '101%, not 100%'],
  ['a value above the maximum', [at(26, 100)], 'above the maximum'],
  ['overlapping ranges', [at(5, 50, 10), at(1, 50, 5)], 'overlap'],
  ['a value inside a range', [at(1, 50, 5), at(3, 50)], 'overlap'],
  ['the same value twice', [at(5, 50), at(5, 50)], 'overlap'],
  ['a backwards range', [at(5, 100, 1)], 'ends before'],
])('rejects %s', (_name, shares, message) => {
  expect(() => planRewards(shares, 100, 25, 1e9)).toThrow(message);
});
