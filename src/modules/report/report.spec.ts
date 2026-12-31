import * as ExcelJS from 'exceljs';
import { LEDGER } from './report-data';
import { ReportService } from './report.service';

const id = (n: number) => `64b0000000000000000000a${n}`;
const orders = [
  {
    _id: id(1),
    orderId: 'BTPL-1',
    productName: 'Tea',
    isActive: true,
    qrCharge: 4,
    gstCharges: 0.72,
    createdAt: new Date('2026-01-01T06:00:00Z'),
  },
  {
    _id: id(2),
    orderId: 'BTPL-2',
    productName: 'Soap',
    isActive: false,
    rewardType: 'random',
    qrCharge: 2,
    gstCharges: 0.36,
    createdAt: new Date('2026-02-01T06:00:00Z'),
  },
];
const qrs = [
  {
    _id: 1,
    qrID: 'aaaa-1',
    serialID: '000001',
    order: id(1),
    amount: 10,
    isUsed: true,
    isActive: true,
  },
  {
    _id: 2,
    qrID: 'aaaa-2',
    serialID: '000002',
    order: id(1),
    amount: 10,
    isUsed: true,
    isActive: true,
  },
  {
    _id: 3,
    qrID: 'aaaa-3',
    serialID: '000003',
    order: id(1),
    amount: 10,
    isUsed: false,
    isActive: true,
    inProgress: true,
    expiresAt: new Date(0),
  },
  {
    _id: 4,
    qrID: 'bbbb-1',
    serialID: '000004',
    order: id(2),
    amount: 50,
    isUsed: false,
    isActive: true,
  },
];
const base = {
  transactionCharge: 2,
  lattitude: '19.076',
  longitude: '72.8777',
  mode: 'upi',
  vpa: 'secret@upi',
  beneAcc: '999988887777',
  beneIfsc: 'HDFC0001234',
};
const txns = [
  // 23:30 on 31 January in India, a Saturday
  {
    ...base,
    _id: 't1',
    transactionID: 'TXN_1',
    qrID: 'aaaa-1',
    name: '=cmd()',
    phone: '9876543210',
    amount: 10,
    payoutStatus: 'SUCCESS',
    createdAt: new Date('2026-01-31T18:00:00Z'),
  },
  {
    ...base,
    _id: 't2',
    transactionID: 'TXN_2',
    qrID: 'aaaa-2',
    name: 'Asha',
    phone: '+91 98765 43210',
    amount: 10,
    payoutStatus: 'PAID',
    createdAt: new Date('2026-02-05T06:00:00Z'),
  },
  {
    ...base,
    _id: 't3',
    transactionID: 'TXN_3',
    qrID: 'bbbb-1',
    name: 'Ravi',
    phone: '9000000001',
    amount: 50,
    payoutStatus: 'REJECTED',
    mode: 'imps',
    lattitude: '0',
    createdAt: new Date('2026-02-06T06:00:00Z'),
    updatedAt: new Date('2026-02-07T06:00:00Z'),
  },
];

/** Just enough of an aggregation for this service. */
const model = (docs: any[], grouped?: (pipeline: any[]) => any[]) => ({
  aggregate: async (pipeline: any[]) => {
    if (grouped && pipeline.some((stage) => stage.$group))
      return grouped(pipeline);
    const match = pipeline[0].$match;
    const ids = match?.qrID?.$in;
    return ids ? docs.filter((doc) => ids.includes(doc.qrID)) : docs;
  },
  findOne: () => ({ lean: async () => docs[0] }),
});
const groupQrs = (pipeline: any[]) => {
  const keyed = pipeline.find((stage) => stage.$group).$group._id;
  if (keyed.amount) {
    return [
      { _id: { order: id(1), amount: 10 }, generated: 3, scanned: 2 },
      { _id: { order: id(2), amount: 50 }, generated: 1, scanned: 0 },
    ];
  }
  return [
    {
      _id: id(1),
      totalQRs: 3,
      scannedQRs: 2,
      expiredQRs: 1,
      totalAmount: 30,
      scannedAmount: 20,
    },
    {
      _id: id(2),
      totalQRs: 1,
      inactiveQRs: 1,
      disabledQRs: 1,
      disabledAmount: 50,
      totalAmount: 50,
      scannedAmount: 0,
    },
  ];
};
const service = new ReportService(
  model(txns) as any,
  model(qrs, groupQrs) as any,
  model(orders) as any,
  model([
    { _id: 'r1', amount: 100, updatedAt: new Date('2026-01-02T00:00:00Z') },
  ]) as any,
  model([]) as any,
  model([{ currentBalance: 70 }]) as any,
);
const page = { page: 1, limit: 50, search: '' };
const analytics = (filters = {}) =>
  service.getAnalytics({ ...page, ...filters } as any);
const records = (query: any, isAdmin = true) =>
  service.getRecords({ ...page, ...query } as any, isAdmin);

describe('figures', () => {
  it('agree with each other and with the records', async () => {
    const report = await analytics();
    expect(report.checks.every((check) => check.ok)).toBe(true);
    expect(report.qr).toMatchObject({
      generated: 4,
      active: 3,
      inactive: 1,
      scanned: 2,
      unscanned: 2,
      disabled: 1,
      available: 1,
      holdExpired: 1,
      scanRate: 50,
    });
    expect(report.transactions).toMatchObject({
      total: 3,
      successful: 2,
      rejected: 1,
      successRate: 66.67,
    });
    expect(report.customers).toMatchObject({
      unique: 2,
      repeat: 1,
      repeatRate: 50,
    });
    expect(report.finance).toMatchObject({
      rewardValue: 80,
      unusedRewards: 60,
      switchedOffRewards: 50,
      paid: 20,
      platformFee: 6,
      gst: 1.08,
      payoutCharges: 4,
    });
    // 100 topped up; 74 paid out, 6 charges, 7.08 fees; 52 refunded
    expect(report.finance.credits).toBe(152);
    expect(report.finance.debits).toBe(83.08);
  });

  it('uses Indian days for dates, months and the heatmap', async () => {
    const january = await analytics({ from: '2026-01-31', to: '2026-01-31' });
    expect(january.transactions.total).toBe(1);
    expect(january.heatmap[5][23]).toBe(1);
    const { months } = (await analytics()).customers;
    expect(months).toEqual([
      expect.objectContaining({
        month: '2026-01',
        newCustomers: 1,
        retentionRate: null,
      }),
      expect.objectContaining({
        month: '2026-02',
        newCustomers: 1,
        returning: 1,
        retained: 1,
        retentionRate: 100,
      }),
    ]);
  });

  it.each([
    [{ campaign: id(1) }, 2, 1],
    [{ product: 'Soap' }, 1, 1],
    [{ rewardType: 'random' }, 1, 1],
    [{ city: 'Mumbai' }, 2, 2],
    [{ city: 'Unknown Location' }, 1, 2],
    [{ state: 'Maharashtra', region: 'Metro' }, 2, 2],
    [{ status: 'rejected' }, 1, 2],
    [{ mode: 'imps' }, 1, 2],
  ])('filter by %j', async (filters, transactions, campaigns) => {
    const report = await analytics(filters);
    expect(report.transactions.total).toBe(transactions);
    expect(report.campaigns).toHaveLength(campaigns);
    expect(report.checks.every((check) => check.ok)).toBe(true);
  });

  it('leaves entries out of the ledger that the filters can’t place', async () => {
    const types = async (filters: any) =>
      new Set(
        (await records({ report: 'ledger', ...filters })).items.map(
          (row) => row.cells[1],
        ),
      );
    expect(await types({})).toContain(LEDGER.topUp);
    expect(await types({ campaign: id(1) })).toEqual(
      new Set([LEDGER.payout, LEDGER.charge, LEDGER.fee, LEDGER.gst]),
    );
    expect(await types({ city: 'Mumbai' })).toEqual(
      new Set([LEDGER.payout, LEDGER.charge]),
    );
  });
});

describe('records', () => {
  it('are exactly the ones behind a chart mark', async () => {
    expect(
      (await records({ report: 'transactions', weekday: '5', hour: '23' }))
        .total,
    ).toBe(1);
    expect(
      (await records({ report: 'customers', visits: 'repeat' })).total,
    ).toBe(1);
    expect((await records({ report: 'qrs', qrState: 'Available' })).total).toBe(
      1,
    );
    // The code itself is on, but its campaign is off
    expect((await records({ report: 'qrs', active: 'inactive' })).total).toBe(1);
    expect((await records({ report: 'qrs', qrState: 'Unscanned' })).total).toBe(
      2,
    );
    expect(
      (await records({ report: 'campaigns', active: 'inactive' })).total,
    ).toBe(1);
  });

  it('hide mobiles from everyone and QR IDs from users, also from search', async () => {
    const admin = JSON.stringify(
      (await records({ report: 'transactions' })).items,
    );
    expect(admin).not.toContain('9876543210');
    expect(admin).toContain('aaaa-1');
    const user = await records({ report: 'transactions' }, false);
    expect(JSON.stringify(user.items)).not.toMatch(/9876543210|aaaa-1/);
    expect(
      (await records({ report: 'transactions', search: '9876543210' })).total,
    ).toBe(0);
  });
});

describe('files', () => {
  const file = (report: string, format: string, filters = {}) =>
    service.exportFile({ ...page, report, format, ...filters } as any);

  it('CSV: everything that matches, safe to open, without payment details', async () => {
    const csv = (await file('all', 'csv')).toString('utf8');
    expect(csv).toContain('All 5 checks passed');
    expect(csv).toContain('"9876543210"');
    expect(csv).toContain(`"'=cmd()"`);
    expect(csv).toContain('2026-01-31 23:30:00');
    expect(csv).not.toMatch(/secret@upi|999988887777|HDFC0001234|72\.8777/);
  });

  it('Excel: one sheet per report with its filters and totals', async () => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(
      (await file('payment', 'xlsx', { status: 'successful' })) as any,
    );
    expect(book.worksheets.map((sheet) => sheet.name)).toEqual([
      'About',
      'Transaction history',
      'Payment exceptions',
      'Success and failure by payment',
    ]);
    expect(
      JSON.stringify(book.getWorksheet('About').getSheetValues()),
    ).toContain('Status: successful');
    const sheet = book.getWorksheet('Transaction history');
    expect(sheet.rowCount).toBe(4);
    expect(sheet.getRow(2).getCell(8).value).toBe('9876543210');
    expect(sheet.getRow(4).getCell(13).value).toBe(20);
  });

  it('PDF: is written for every report', async () => {
    const pdf = await file('all', 'pdf');
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(10_000);
  });
});
