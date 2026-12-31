import { QR_STATE_TOTALS, qrState, qrStateFields } from './qr-state';

/** The few Mongo expressions these stages use. */
function evaluate(expression: any, doc: any): any {
  if (typeof expression === 'string' && expression.startsWith('$'))
    return doc[expression.slice(1)];
  if (expression === null || typeof expression !== 'object') return expression;
  if (expression instanceof Date || Array.isArray(expression)) return expression;
  const [[operator, args]] = Object.entries<any>(expression);
  const values = () => args.map((arg: any) => evaluate(arg, doc));
  const operators: Record<string, () => any> = {
    $ifNull: () => values().find((value: any) => value != null),
    $eq: () => values()[0] === values()[1],
    $gt: () => values()[0] > values()[1],
    $in: () => values()[1].includes(values()[0]),
    $or: () => values().some(Boolean),
    $and: () => values().every(Boolean),
    $not: () => !values()[0],
    $cond: () => (values()[0] ? values()[1] : values()[2]),
  };
  return operators[operator]();
}

const now = new Date('2026-12-31T00:00:00Z');
const later = new Date('2027-01-01T00:00:00Z');
const code = (fields: any) => ({ order: 'a', amount: 200, isUsed: false, isActive: true, ...fields });
const codes = [
  code({ isUsed: true }),
  code({}),
  code({ isActive: false }),
  code({ inProgress: true, expiresAt: later }),
  code({ inProgress: true, expiresAt: new Date(0) }),
  // An old campaign with large amounts
  code({ order: 'b', amount: 50_000 }),
  code({ order: 'b', amount: 50_000, isUsed: true }),
];

function totals(activeOrders: string[]) {
  const { $project } = qrStateFields(activeOrders, now);
  const rows = codes.map((doc) =>
    Object.fromEntries(
      Object.entries($project).map(([key, expression]) => [
        key,
        expression === 1 ? doc[key] : evaluate(expression, doc),
      ]),
    ),
  );
  return Object.fromEntries(
    Object.entries<any>(QR_STATE_TOTALS).map(([key, { $sum }]) => [
      key,
      rows.reduce((sum, row) => sum + evaluate($sum, row), 0),
    ]),
  );
}

it('switching a campaign off makes all of its codes inactive', () => {
  expect(totals(['a', 'b'])).toMatchObject({ totalQRs: 7, inactiveQRs: 1 });
  expect(totals(['a'])).toMatchObject({ totalQRs: 7, inactiveQRs: 3 });
  expect(totals(['a', 'b']).inactiveQRs).toBe(1); // and back on again
});

it('tells switched-off value apart from value that can still be paid', () => {
  const { totalAmount, scannedAmount, disabledAmount } = totals(['a']);
  expect([totalAmount, scannedAmount, disabledAmount]).toEqual([101_000, 50_200, 50_200]);
  expect(totalAmount - scannedAmount - disabledAmount).toBe(600);
});

it('puts every code in the same state as the single-code rule', () => {
  const states = codes.map((doc) => qrState(doc, doc.order === 'a', now));
  const count = (state: string) => states.filter((one) => one === state).length;
  expect(totals(['a'])).toMatchObject({
    scannedQRs: count('Scanned'),
    disabledQRs: count('Disabled'),
    heldQRs: count('On hold'),
    expiredQRs: count('Hold expired'),
  });
});
