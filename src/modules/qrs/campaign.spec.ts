import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QRProcessor } from 'src/providers/queue/qr.processor';
import { CampaignHistoryService } from './campaign-history.service';
import { CampaignHistoryQueryDTO } from './dto/campaign-history-query.dto';
import { CampaignService } from './campaign.service';
import { GenerateQRDTO } from './dto/generate-qr.dto';
import { RewardType } from './reward-plan';

jest.mock('qrcode', () => ({ toDataURL: async () => 'data:' }));
process.env.STATIC_URL = 'https://api.example.com';
const image = (kind: string) =>
  `https://api.example.com/uploads/${kind}-1-${'a'.repeat(24)}.png`;
const at = (value: number, percentage: number) => ({
  min: value,
  max: value,
  percentage,
});

const random = {
  quantity: 100,
  rewardType: RewardType.RANDOM,
  maxPerQr: 650,
  rewardBudget: 7000,
  shares: [
    at(10, 50),
    at(50, 25),
    at(100, 15),
    at(250, 7),
    at(500, 2),
    at(650, 1),
  ],
  productId: '64b0000000000000000000c1',
  bannerUrl: image('banner'),
  logoUrl: image('logo'),
};

function setup({ balance = 1000, active = true, fail = false } = {}) {
  const wallet = { balance };
  const orders: any[] = [];
  const generated: any[] = [];
  const service = new CampaignService(
    {
      createQROrder: async (order: any) => {
        if (fail) throw new Error('database');
        orders.push(order);
        return { ...order, _id: 'o1', baseUrl: 'u' };
      },
      createFinance: async () => undefined,
      generateMultipleQR: (_user: any, reward: any) => generated.push(reward),
    } as any,
    {
      tryDebit: async (amount: number) =>
        wallet.balance >= amount
          ? { currentBalance: (wallet.balance -= amount) }
          : null,
      addAmount: async (amount: number) => (wallet.balance += amount),
    } as any,
    {
      calculateQRCharges: async (n: number) => ({ qrCharge: n, gst: 18 }),
    } as any,
    {
      findById: async () => ({ _id: random.productId, name: 'Tea', active }),
    } as any,
  );
  return { service, wallet, orders, generated };
}

it("previews the client's example: ₹6,650 + ₹100 + ₹18 = ₹6,768", async () => {
  expect(await setup().service.preview(random)).toMatchObject({
    maxRewards: 6650,
    platformFee: 100,
    gst: 18,
    fees: 118,
    totalCost: 6768,
  });
});

it('charges only the fees and hands out exactly the planned rewards', async () => {
  const { service, wallet, orders, generated } = setup();
  await service.create('u1', random as any);
  expect(wallet.balance).toBe(882);
  expect(generated[0]).toHaveLength(100);
  expect(generated[0].reduce((a: number, b: number) => a + b)).toBe(6650);
  expect(orders[0]).toMatchObject({
    qrAmount: 6650,
    baseAmount: 650,
    totalCharge: 118,
  });
});

it('charges nothing when the campaign can not be created', async () => {
  for (const [options, message, dto] of [
    [{ fail: true }, 'Nothing was charged', random],
    [{ active: false }, 'inactive', random],
    [{ balance: 100 }, 'insufficient', random],
    [{}, 'over the reward budget', { ...random, rewardBudget: 1000 }],
    [{}, 'banner', { ...random, bannerUrl: 'https://elsewhere.example/b.png' }],
  ] as const) {
    const { service, wallet, generated } = setup(options);
    const before = wallet.balance;
    await expect(service.create('u1', dto as any)).rejects.toThrow(message);
    expect(wallet.balance).toBe(before);
    expect(generated).toEqual([]);
  }
});

it('requires product, banner, logo and whole-rupee rewards', async () => {
  const invalid = async (dto: any) =>
    (await validate(plainToInstance(GenerateQRDTO, dto))).map(
      (e) => e.property,
    );
  const fixed = {
    ...random,
    rewardType: undefined,
    amount: 5,
    maxPerQr: undefined,
    shares: undefined,
    rewardBudget: undefined,
  };
  expect(await invalid(random)).toEqual([]);
  expect(await invalid(fixed)).toEqual([]);
  expect(await invalid({ ...fixed, amount: undefined })).toEqual(['amount']);
  expect((await invalid({ quantity: 5, amount: 1 })).sort()).toEqual([
    'bannerUrl',
    'logoUrl',
    'productId',
  ]);
  expect(
    await invalid({
      ...random,
      shares: [{ min: 1.5, max: 2, percentage: 100 }],
    }),
  ).toEqual(['shares']);
  expect(
    (
      await invalid({ ...random, shares: undefined, maxPerQr: undefined })
    ).sort(),
  ).toEqual(['maxPerQr', 'shares']);
});

it('a retried batch adds only the missing codes, with their own amounts', async () => {
  const stored: any[] = [];
  let failures = 1;
  const qrModel = {
    distinct: async () => stored.map((qr) => qr.qrID),
    insertMany: async (docs: any[]) => {
      if (failures-- > 0) {
        stored.push(...docs.slice(0, 2)); // the connection drops half way
        throw new Error('lost');
      }
      stored.push(...docs);
      return docs;
    },
  };
  let serial = 0;
  const counter = {
    findOneAndUpdate: () => ({ lean: async () => ({ seq: ++serial }) }),
  };
  const processor: any = new QRProcessor(
    null,
    qrModel as any,
    null,
    null,
    counter as any,
  );
  jest.spyOn(processor.logger, 'error').mockImplementation(() => undefined);
  jest.spyOn(processor.logger, 'log').mockImplementation(() => undefined);
  const job: any = {
    name: 'generate-qr-batch',
    data: {
      userId: 'u',
      link: 'l',
      batchSize: 4,
      amounts: [1, 2, 3, 4],
      orderId: 'o',
    },
    updateData: async (data: any) => (job.data = data),
  };
  await expect(processor.handleJob(job)).rejects.toThrow('lost');
  await processor.handleJob(job);
  expect(stored.map((qr) => qr.amount)).toEqual([1, 2, 3, 4]);
  expect(new Set(stored.map((qr) => qr.qrID)).size).toBe(4);
});

it('campaign history: totals, masking and complete export', async () => {
  const O = '64b0000000000000000000a1';
  const qrs = [
    { qrID: 'aaaa-1', serialID: '1', amount: 10, isUsed: true },
    { qrID: 'bbbb-2', serialID: '2', amount: 20, isUsed: true },
    { qrID: 'cccc-3', serialID: '3', amount: 40, isUsed: false },
  ];
  const tx = {
    name: 'Asha',
    phone: '+919876543210',
    lattitude: '28.367',
    longitude: '79.43',
    beneAcc: '123456789012',
    createdAt: new Date(),
  };
  const transactions = [
    {
      ...tx,
      transactionID: 'T1',
      qrID: 'aaaa-1',
      amount: 10,
      payoutStatus: 'SUCCESS',
    },
    {
      ...tx,
      transactionID: 'T2',
      qrID: 'bbbb-2',
      amount: 20,
      payoutStatus: 'PENDING',
      phone: '9876543210',
      lattitude: '0',
    },
  ];
  const model = (rows: any[]) => ({ aggregate: async () => rows }) as any;
  const service = new CampaignHistoryService(
    model(qrs),
    model([{ _id: O, orderId: 'BTPL-1' }]),
    model(transactions),
  );
  const query = (fields = {}) =>
    Object.assign(new CampaignHistoryQueryDTO(), fields);

  const { summary, items } = await service.getHistory(O, query(), false);
  expect(summary).toEqual({
    generated: 3,
    scanned: 2,
    unscanned: 1,
    customers: 1,
    transactions: 2,
    scannedAmount: 30,
    payoutAmount: 10,
    remainingReward: 40,
    cities: [
      { city: 'Bareilly', transactions: 1 },
      { city: 'Unknown Location', transactions: 1 },
    ],
  });
  expect(items).toHaveLength(3);
  const text = JSON.stringify(items);
  for (const secret of ['9876543210', 'aaaa-1', '28.367', '123456789012'])
    expect(text).not.toContain(secret);
  const unscanned = await service.getHistory(
    O,
    query({ show: 'unscanned' }),
    true,
  );
  expect(unscanned.items.map((row) => row.qrID)).toEqual(['cccc-3']);
  expect(
    (await service.getHistory(O, query({ search: '98765' }), false)).total,
  ).toBe(0);

  const exported = await service.exportHistory(O, query());
  expect(exported).toHaveLength(3);
  expect(exported[0].mobile).toBe('9876543210');
  expect(JSON.stringify(exported)).not.toMatch(/28\.367|lat|123456789012/);
  await expect(service.getHistory('nope', query(), true)).rejects.toThrow(
    'Invalid',
  );
});
