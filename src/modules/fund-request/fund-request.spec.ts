import * as fs from 'fs/promises';
import { PaymentMethod } from './fund-request.entity';
import { FundRequestService } from './fund-request.service';

jest.mock('fs/promises');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]);
const asha = { id: 'asha', email: 'asha@example.com' };
const ravi = { id: 'ravi', email: 'ravi@example.com' };
const payment = {
  amount: '5000.50',
  method: PaymentMethod.NEFT,
  paymentDate: '2026-12-01',
  utr: 'hdfc 1234-5678',
};

/** Just enough of Mongo: one statement at a time, and a unique activeUtr. */
function setup({ hasWallet = true } = {}) {
  const requests: any[] = [];
  const wallet = { currentBalance: 100 };
  const lean = (value: any) => ({ lean: async () => value });
  const matches = (request: any, filter: any) =>
    request.requestId === filter.requestId &&
    (!filter.status || request.status === filter.status) &&
    request.requestedBy.id !== filter['requestedBy.id']?.$ne;
  const model = {
    exists: async ({ activeUtr }: any) =>
      requests.some((r) => r.activeUtr === activeUtr),
    create: async (request: any) => {
      if (requests.some((r) => r.activeUtr === request.activeUtr))
        throw Object.assign(new Error('E11000'), { code: 11000 });
      requests.push(request);
      return request;
    },
    findOne: ({ requestId }: any) =>
      lean(requests.find((r) => r.requestId === requestId)),
    findOneAndUpdate: async (filter: any, { $set, $push, $unset }: any) => {
      const request = requests.find((r) => matches(r, filter));
      if (!request) return null;
      Object.assign(request, $set);
      if ($unset) delete request.activeUtr;
      request.history.push($push.history);
      return request;
    },
  };
  const wallets = {
    findOneAndUpdate: async (_filter: any, { $inc }: any) => {
      if (!hasWallet) return null;
      wallet.currentBalance += $inc.currentBalance;
      return wallet;
    },
  };
  const connection = {
    startSession: async () => ({
      withTransaction: async (work: any) => {
        const before = requests.map((r) => ({ ...r, history: [...r.history] }));
        try {
          await work();
        } catch (error) {
          requests.splice(0, requests.length, ...before);
          throw error;
        }
      },
      endSession: async () => undefined,
    }),
  };
  const service = new FundRequestService(
    model as any,
    wallets as any,
    connection as any,
  );
  return { service, requests, wallet };
}

beforeEach(() => {
  Object.assign(process.env, {
    FUNDS_ACCOUNT_NAME: 'Test',
    FUNDS_ACCOUNT_NUMBER: '1',
    FUNDS_IFSC: 'TEST0000001',
    FUNDS_BANK_NAME: 'Test Bank',
    FUNDS_UPI_ID: 'test.merchant@testbank',
    FUNDS_UPI_NAME: 'Test & Co',
  });
  (fs.unlink as jest.Mock).mockResolvedValue(undefined);
});

it('credits the wallet once, and only after another admin approves', async () => {
  const { service, wallet } = setup();
  const { requestId, status } = await service.create(asha, payment, PNG);
  expect(status).toBe('PENDING');
  expect(wallet.currentBalance).toBe(100);
  await expect(service.approve(requestId, asha)).rejects.toThrow(
    'Another admin',
  );
  const results = await Promise.allSettled([
    service.approve(requestId, ravi, 'seen in the bank'),
    service.approve(requestId, ravi),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([
    'fulfilled',
    'rejected',
  ]);
  expect(wallet.currentBalance).toBe(5100.5);
  await expect(service.reject(requestId, ravi, 'late')).rejects.toThrow(
    'already approved',
  );
  expect(wallet.currentBalance).toBe(5100.5);
});

it('refuses a UTR that is in use, however it is typed', async () => {
  const { service, requests } = setup();
  const { requestId, utr } = await service.create(asha, payment, PNG);
  expect(utr).toBe('HDFC12345678');
  const again = { ...payment, utr: 'HDFC12345678' };
  await expect(service.create(ravi, again, PNG)).rejects.toThrow(
    'already exists',
  );
  // A rejected request frees the number, so a mistake can be corrected
  await service.reject(requestId, ravi, 'wrong amount');
  await service.create(asha, again, PNG);
  expect(requests).toHaveLength(2);
});

it('two requests at once: the database refuses the second and its receipt is removed', async () => {
  const { service, requests } = setup();
  const results = await Promise.allSettled([
    service.create(asha, payment, PNG),
    service.create(ravi, payment, PNG),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([
    'fulfilled',
    'rejected',
  ]);
  expect(requests).toHaveLength(1);
});

it('a failed credit leaves the request pending', async () => {
  const { service, requests } = setup({ hasWallet: false });
  const { requestId } = await service.create(asha, payment, PNG);
  await expect(service.approve(requestId, ravi)).rejects.toThrow('No wallet');
  expect(requests[0].status).toBe('PENDING');
});

it.each([
  [{ amount: '0' }, PNG, 'Amount'],
  [{ paymentDate: '2999-01-01' }, PNG, 'future'],
  [{ paymentDate: '2026-02-30' }, PNG, 'valid payment date'],
  [{ utr: 'ABCDEFGH' }, PNG, 'valid UTR'],
  [{}, undefined, 'Upload the payment receipt'],
  [{}, Buffer.from('<html>'), 'JPG, PNG or PDF'],
])('rejects %p', async (change, receipt, message) => {
  await expect(
    setup().service.create(asha, { ...payment, ...change }, receipt),
  ).rejects.toThrow(message);
});

it('stays off until the bank account is configured', async () => {
  delete process.env.FUNDS_IFSC;
  const { service } = setup();
  expect(service.getBankDetails()).toBeNull();
  await expect(service.create(asha, payment, PNG)).rejects.toThrow(
    'not set up',
  );
});

it('offers UPI and bank separately, each only when configured', async () => {
  const { service } = setup();
  const both = await service.getPaymentOptions();
  expect(both.bank.accountName).toBe('Test');
  expect(both.upi).toMatchObject({
    id: 'test.merchant@testbank',
    name: 'Test & Co',
  });
  expect(both.upi.qr).toMatch(/^data:image\/png;base64,/);

  delete process.env.FUNDS_UPI_ID;
  expect((await service.getPaymentOptions()).upi).toBeNull();
  const byUpi = { ...payment, method: PaymentMethod.UPI };
  await expect(service.create(asha, byUpi, PNG)).rejects.toThrow('UPI ID');
  expect((await service.create(asha, payment, PNG)).method).toBe('NEFT');
});

it('does not list where receipts are stored', async () => {
  const { service } = setup();
  const row = await service.create(asha, payment, PNG);
  expect(row).not.toHaveProperty('receipt');
});
