import { CustomerService } from './customer.service';

const day = (d: string) => new Date(`2026-12-${d}T06:00:00Z`);
const NOIDA = { lattitude: '28.535', longitude: '77.391' };
const BAREILLY = { lattitude: '28.367', longitude: '79.43' };
let n = 0;
const tx = (mobile: string, qrID: string, at: string, more: any = {}) => ({
  _id: `t${++n}`,
  transactionID: `TXN_${n}`,
  mobile,
  qrID,
  amount: 10,
  payoutStatus: 'SUCCESS',
  name: 'A',
  email: 'a@example.com',
  createdAt: day(at),
  ...BAREILLY,
  ...more,
});
const A = '9876543210';
const B = '9876543211';
const O1 = '64b000000000000000000001';
const O2 = '64b000000000000000000002';

// As the database returns them: oldest first, mobile already normalized
const rows = [
  tx(A, 'q1-secret', '01', { payoutStatus: 'REJECTED' }),
  tx(A, 'q1-secret', '02'), // same code, retried
  tx(A, 'q2-secret', '03', { ...NOIDA, name: 'Asha', email: '' }),
  tx(A, 'q3-secret', '04', { payoutStatus: 'PENDING', name: 'Asha' }),
  tx(B, 'q4-secret', '05', { name: '', email: undefined, lattitude: '0' }),
  tx(B, 'q5-secret', '06', { name: '', email: undefined, lattitude: 'x' }),
];
const service = new CustomerService(
  { aggregate: async () => rows, countDocuments: async () => 7 } as any,
  {
    aggregate: async () => [
      { qrID: 'q1-secret', serialID: '1', order: O1 },
      { qrID: 'q2-secret', serialID: '2', order: O2 },
      { qrID: 'q3-secret', serialID: '3', order: O1 },
      { qrID: 'q4-secret', serialID: '4', order: O1 },
    ],
  } as any,
  {
    aggregate: async () => [
      { _id: O1, orderId: 'BTPL-1', productName: 'Tea' },
      { _id: O2, orderId: 'BTPL-2', productName: 'Soap' },
    ],
  } as any,
);
const list = async (query: any = {}, isAdmin = true) =>
  service.getCustomers({ page: 1, limit: 10, ...query } as any, isAdmin);
const ids = async (query: any, isAdmin = true) =>
  (await list(query, isAdmin)).items.map((c) => c.scans);

it('totals per customer: codes, attempts, value and money received', async () => {
  const { items, summary, withoutMobile } = await list({ sortDir: 'asc' });
  expect(items[0]).toMatchObject({
    name: 'Asha',
    email: 'a@example.com',
    scans: 3,
    transactions: 4,
    scannedValue: 30,
    amountPaid: 20,
    firstScanAt: day('01'),
    lastScanAt: day('04'),
  });
  expect(items[0].campaigns).toEqual(['BTPL-1 · Tea', 'BTPL-2 · Soap']);
  // Nothing known: null, which the portal shows as N/A
  expect(items[1]).toMatchObject({
    name: null,
    email: null,
    cities: ['Unknown Location'],
  });
  expect(summary).toEqual({ customers: 2, amountPaid: 40, transactions: 6 });
  expect(withoutMobile).toBe(1);
});

it('filters choose customers without changing their lifetime totals', async () => {
  expect(await ids({ city: 'Bareilly' })).toEqual([3]);
  expect(await ids({ campaign: O2 })).toEqual([3]);
  expect(await ids({ campaign: O2, city: 'Bareilly' })).toEqual([]); // not one scan
  expect(await ids({ from: '2026-12-05' })).toEqual([2]);
  expect(await ids({ to: '2026-12-01' })).toEqual([3]);
  expect(await ids({ minScans: 3 })).toEqual([3]);
  expect(await ids({ maxScans: 2, minAmount: 20 })).toEqual([2]);
  expect(await ids({ sortBy: 'scans', sortDir: 'asc' })).toEqual([2, 3]);
  // Missing names stay last either way
  expect(await ids({ sortBy: 'name', sortDir: 'asc' })).toEqual([3, 2]);
  expect(await ids({ sortBy: 'name', sortDir: 'desc' })).toEqual([3, 2]);
});

it('date filters use Indian days', async () => {
  rows[5].createdAt = new Date('2026-12-06T19:00:00Z'); // 7 December in India
  expect(await ids({ from: '2026-12-07' })).toEqual([2]);
  rows[5].createdAt = day('06');
});

it('history lists every attempt, newest first', async () => {
  const { items } = await list({ sortDir: 'asc' });
  const { events } = await service.getHistory(items[0].id, true);
  expect(events.map((e) => e.status)).toEqual([
    'PENDING',
    'SUCCESS',
    'SUCCESS',
    'REJECTED',
  ]);
  expect(events[1]).toMatchObject({
    qrID: 'q2-secret',
    serialID: '2',
    campaignCode: 'BTPL-2',
    campaign: 'Soap',
    amount: 10,
    lat: NOIDA.lattitude,
    lon: NOIDA.longitude,
  });
  expect(await service.getHistory('unknown', true)).toBeNull();
});

it('protects private data', async () => {
  for (const isAdmin of [true, false]) {
    const page = await list({}, isAdmin);
    const history = await service.getHistory(page.items[1].id, isAdmin);
    const text = JSON.stringify([page, history]);
    expect(text).not.toContain(A);
    expect(text.includes(NOIDA.lattitude)).toBe(isAdmin);
    expect(text.includes('q2-secret')).toBe(isAdmin);
  }
  expect(await ids({ search: '98765' }, false)).toEqual([]);
  expect(await ids({ search: '+91 98765 43210' }, false)).toEqual([3]);
  const file = await service.exportCustomers({} as any);
  expect(file).toHaveLength(2);
  expect(file.map((c) => c.mobile)).toContain(A);
  expect(JSON.stringify(file)).not.toMatch(/28\.|secret|TXN_/);
});
