import { TransactionQueryDTO } from './dto/transaction-query.dto';
import { TransactionService } from './transaction.service';

const row = {
  _id: '1',
  transactionID: 'TXN_1',
  qrID: 'abcd1234-ef567890',
  serialID: '7',
  name: 'Asha',
  email: 'asha@example.com',
  phone: '+91 98765-43210', // as some old records hold it
  amount: 10,
  mode: 'imps',
  vpa: 'asha.secret@upi',
  beneName: 'Secret Name',
  beneAcc: '123456789012',
  beneIfsc: 'HDFC0001234',
  lattitude: '28.367',
  longitude: '79.43',
  userSelfie: 'selfie.jpg',
  payoutStatus: 'SUCCESS',
  createdAt: new Date(),
};

const service = (rows: any[]) => {
  const aggregate = jest.fn(async (_pipeline: any[]) => rows);
  const qrs = { aggregate: async () => [{ qrID: row.qrID, serialID: '7', order: 'o1' }] };
  const orders = { aggregate: async () => [{ _id: 'o1', orderId: 'BTPL-000080', productName: 'Tea' }] };
  return {
    aggregate,
    tx: new TransactionService({ aggregate } as any, qrs as any, orders as any),
  };
};
const query = (fields: Partial<TransactionQueryDTO> = {}) =>
  Object.assign(new TransactionQueryDTO(), fields);

it('exports every row, without banking details or coordinates', async () => {
  const { tx } = service(new Array(37).fill(row));
  const rows = await tx.exportTransactions({});
  expect(rows).toHaveLength(37);
  expect(rows[0]).toMatchObject({
    phone: '9876543210',
    city: 'Bareilly',
    serialID: '7',
    campaignCode: 'BTPL-000080',
  });
  const text = JSON.stringify(rows);
  for (const secret of [
    row.vpa, row.beneName, row.beneAcc, row.beneIfsc,
    row.lattitude, row.longitude, row.userSelfie,
    'vpa', 'bene', 'lattitude', 'longitude',
  ])
    expect(text).not.toContain(secret);
});

it('filters, sorts and totals every record, and the export matches the list', async () => {
  const rows = [
    { ...row, _id: '1', transactionID: 'A', amount: 5 },
    { ...row, _id: '2', transactionID: 'B', amount: 50, lattitude: '0', longitude: '0' },
    { ...row, _id: '3', transactionID: 'C', amount: 20, payoutStatus: 'REJECTED' },
  ];
  const { tx } = service(rows);
  const both = async (fields: Partial<TransactionQueryDTO>) => {
    const [list] = await tx.getTransactions(query(fields), true);
    const exported = await tx.exportTransactions(query(fields));
    const ids = list.data.map((r: any) => r.transactionID);
    expect(exported.map((r: any) => r.transactionID)).toEqual(ids);
    return ids;
  };
  expect(await both({ sortBy: 'amount', sortDir: 'desc' })).toEqual(['B', 'C', 'A']);
  // Unknown cities last, whichever way the column is sorted
  expect((await both({ sortBy: 'city', sortDir: 'asc' }))[2]).toBe('B');
  expect((await both({ sortBy: 'city', sortDir: 'desc' }))[2]).toBe('B');
  expect(await both({ city: 'Bareilly' })).toEqual(['A', 'C']);
  expect(await both({ city: 'Unknown Location' })).toEqual(['B']);
  expect(await both({ search: 'bareil' })).toEqual(['A', 'C']);
  expect(await both({ search: 'btpl-000080' })).toHaveLength(3);
  expect(await both({ campaign: 'other' })).toEqual([]);

  const [page] = await tx.getTransactions(query({ limit: 1, page: 2 }), true);
  expect(page.data).toHaveLength(1);
  expect(page.summary).toEqual({ total: 3, amount: 75, paid: 2, pending: 0, failed: 1 });
  expect(page.options.cities).toEqual(['Bareilly', 'Unknown Location']);
});

it('the list masks personal and banking details on the server', async () => {
  const { tx } = service([row]);
  for (const isAdmin of [true, false]) {
    const [{ data }] = await tx.getTransactions(query(), isAdmin);
    expect(data[0].phone).toBe('98765***10');
    const text = JSON.stringify(data);
    for (const secret of ['9876543210', row.phone, row.vpa, row.beneName, row.beneAcc, row.beneIfsc])
      expect(text).not.toContain(secret);
    // Coordinates and whole QR IDs are for admins
    expect(text.includes(row.lattitude)).toBe(isAdmin);
    expect(text.includes(row.qrID)).toBe(isAdmin);
  }
});

it('a regular user cannot find a masked value by guessing part of it', async () => {
  const { tx } = service([row]);
  const found = async (search: string, isAdmin: boolean) =>
    (await tx.getTransactions(query({ search }), isAdmin))[0].data.length;
  expect(await found('98765', false)).toBe(0);
  expect(await found('+91 9876543210', false)).toBe(1);
  expect(await found('98765', true)).toBe(1);
  expect(await found('abcd1234', false)).toBe(0);
  expect(await found(row.qrID, false)).toBe(1);
  expect(await found('asha.secret', true)).toBe(0); // UPI IDs can't be searched
});

it('says why a payout failed and what became of its QR code', async () => {
  const failed = { ...row, payoutStatus: 'REJECTED', failureReason: 'Invalid IFSC' };
  const { tx, aggregate } = service([]);
  const code = (qrID: string, payoutStatus: string) => ({ ...failed, qrID, payoutStatus });
  aggregate
    .mockResolvedValueOnce([
      code('retried', 'REJECTED'),
      code('waiting', 'REJECTED'),
      code('open', 'FAILED'),
      { ...row, qrID: 'fine' },
    ])
    .mockResolvedValueOnce([code('retried', 'SUCCESS'), code('waiting', 'PENDING')]);
  const rows = await tx.exportTransactions({});
  expect(rows[0].failureReason).toBe('Invalid IFSC');
  expect(rows.map((r) => r.resolution)).toEqual([
    'Paid on another attempt',
    'Another attempt is in progress',
    'Not paid yet: the customer can scan the code again',
    null,
  ]);
});

it('keeps account numbers and UPI IDs out of the stored failure reason', async () => {
  const findOneAndUpdate = jest.fn();
  const tx = new TransactionService({ findOneAndUpdate } as any, null, null);
  await tx.settlePendingTransaction('T', 'REJECTED' as any, 'Account 123456789012 of asha.b@upi is closed');
  expect(findOneAndUpdate.mock.calls[0][1].$set).toEqual({
    payoutStatus: 'REJECTED',
    failureReason: 'Account *** of *** is closed',
  });
});
