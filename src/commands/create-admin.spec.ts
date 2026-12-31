import { UserService } from 'src/modules/user/user.service';
import { createAdmin } from './create-admin';

const input = {
  fullName: 'Asha Rao',
  email: ' Asha@Example.com ',
  phoneNumber: '+91 98765 43210',
  password: 'long-enough',
};

const setup = (existing: any = null) => {
  const session = {
    withTransaction: (fn: any) => fn(),
    endSession: async () => undefined,
  };
  const found = () => {
    const result: any = Promise.resolve(existing);
    result.collation = async () => existing;
    return result;
  };
  const userModel = {
    findOne: found,
    create: jest.fn(async ([user]: any[], _options: any) => [
      { _id: 'u1', ...user },
    ]),
  };
  const walletModel = {
    findOneAndUpdate: jest.fn(async (..._args: any[]) => ({
      currentBalance: 10,
    })),
  };
  const service = new UserService(
    { startSession: async () => session } as any,
    userModel as any,
    walletModel as any,
  );
  const run = (changes = {}) =>
    createAdmin(service, walletModel as any, { ...input, ...changes });
  return { run, session, userModel, walletModel };
};

it('creates an admin and credits the shared wallet in one transaction', async () => {
  const { run, session, userModel, walletModel } = setup();
  const { user, wallet } = await run();

  expect(user).toMatchObject({
    email: 'asha@example.com',
    phoneNumber: '9876543210',
    role: 'admin',
  });
  expect(wallet.currentBalance).toBe(10);
  expect(userModel.create.mock.calls[0][1].session).toBe(session);
  const [filter, update, options] = walletModel.findOneAndUpdate.mock.calls[0];
  expect(filter).toEqual({});
  expect(update.$inc).toEqual({ currentBalance: 10 });
  expect(update.$setOnInsert.user).toBe('u1');
  expect(options).toMatchObject({ upsert: true, session });
});

it.each([
  ['a short password', { password: 'short' }],
  ['a bad email', { email: 'nope' }],
  ['a bad mobile', { phoneNumber: '12345' }],
])('changes nothing for %s', async (_name, changes) => {
  const { run, userModel, walletModel } = setup();
  await expect(run(changes)).rejects.toThrow();
  expect(userModel.create).not.toHaveBeenCalled();
  expect(walletModel.findOneAndUpdate).not.toHaveBeenCalled();
});

it('does not credit the wallet when the account already exists', async () => {
  const { run, walletModel } = setup({ _id: 'old' });
  await expect(run()).rejects.toThrow('Already registered');
  expect(walletModel.findOneAndUpdate).not.toHaveBeenCalled();
});
