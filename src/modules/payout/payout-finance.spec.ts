import { PayoutController } from './payout.controller';
import { PayoutService } from './payout.service';

/** Runs the real controller and service on in-memory state. */
function setup({ pay, updateFinance }: { pay?: any; updateFinance?: any } = {}) {
  const state = { scanned: 0, wallet: 100, used: false, tx: null as any };
  const qr = { order: 'o1', amount: 10 };
  const provider = { status: 'PENDING' };
  const qrs = {
    claimQr: async () => (state.used ? null : ((state.used = true), qr)),
    unUseQrCode: async () => ((state.used = false), qr),
    getOrderByID: async () => ({ isActive: true }),
    updateFinance: updateFinance ?? (async () => void state.scanned++),
    revertFinance: async () => void state.scanned--,
  };
  const tx = {
    createTransaction: async (t: any) =>
      void (state.tx = { ...t, payoutStatus: 'PENDING' }),
    settlePendingTransaction: async (_: string, status: string) => {
      if (state.tx.payoutStatus !== 'PENDING') return null;
      state.tx.payoutStatus = status;
      return state.tx;
    },
  };
  const wallet = {
    tryDebit: async (n: number) => ({ currentBalance: (state.wallet -= n) }),
    addAmount: async (n: number) => void (state.wallet += n),
  };
  const cashfree = {
    singlePayout: pay ?? (async () => undefined),
    verifyPayout: async () => ({ success: true, data: provider }),
  };
  const service = new PayoutService(
    tx as any, qrs as any, wallet as any, cashfree as any, null as any,
  );
  const controller = new PayoutController(
    service, qrs as any, tx as any, cashfree as any, wallet as any,
    { calculateTransactionCharges: async () => 2 } as any,
    { verifyClaimToken: () => ({ phone: '9876543210' }) } as any,
  );
  jest.spyOn((controller as any).logger, 'error').mockImplementation();
  const start = () =>
    controller.generateQRCode({
      mobileNumber: '9876543210', paymentMode: 'upi', qrID: 'q1',
    } as any);
  const settle = (status: string) => {
    provider.status = status;
    return service.reconcile(state.tx);
  };
  return { state, start, settle };
}

const failWith = (status?: number) => async () => {
  throw Object.assign(new Error('provider'), { status });
};
const untouched = { scanned: 0, wallet: 100, used: false };
const counted = { scanned: 1, wallet: 88, used: true };

it('counts a successful payout once', async () => {
  const { state, start, settle } = setup();
  await start();
  await settle('SUCCESS');
  expect(state).toMatchObject(counted);
});

it('leaves no trace of a payout the provider rejects at once', async () => {
  const { state, start } = setup({ pay: failWith(422) });
  await expect(start()).rejects.toThrow('rejected');
  expect(state).toMatchObject(untouched);
});

it('counts a payout that times out but later succeeds', async () => {
  const { state, start, settle } = setup({ pay: failWith() });
  await start();
  await settle('SUCCESS');
  expect(state).toMatchObject(counted);
});

it('reverses a payout that times out and later fails, only once', async () => {
  const { state, start, settle } = setup({ pay: failWith(504) });
  await start();
  await settle('FAILED');
  await settle('FAILED');
  expect(state).toMatchObject(untouched);
});

it('pays nobody when the counters cannot be updated', async () => {
  const pay = jest.fn();
  const { state, start } = setup({ pay, updateFinance: failWith() });
  await expect(start()).rejects.toThrow('Could not start');
  expect(pay).not.toHaveBeenCalled();
  expect(state).toMatchObject(untouched);
  expect(state.tx.payoutStatus).toBe('REJECTED');
});
