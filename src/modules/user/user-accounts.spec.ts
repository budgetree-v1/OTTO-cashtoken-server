import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { UserSchema } from './entitiy/user.entity';
import { UserController } from './user.controller';
import { UserService } from './user.service';

const ID = '64b000000000000000000001';
const OTHER_ID = '64b000000000000000000002';

/** Only what the service uses; `create` can fail like a unique index does. */
const fakeModel = (users: any[]) => {
  const model = {
    createError: null as any,
    findOne: (q: any) => {
      const run = (ignoreCase: boolean) =>
        users.find((u) =>
          Object.entries<any>(q).every(([k, v]) => {
            if (v?.$ne) return String(u[k]) !== String(v.$ne);
            if (v instanceof RegExp) return v.test(u[k]);
            return ignoreCase
              ? u[k].toLowerCase() === v.toLowerCase()
              : u[k] === v;
          }),
        ) ?? null;
      return {
        collation: async () => run(true),
        then: (ok: any, fail: any) => Promise.resolve(run(false)).then(ok, fail),
      };
    },
    findById: async (id: any) => users.find((u) => u._id === String(id)),
    create: async ([user]: any[]) => {
      if (model.createError) throw model.createError;
      users.push({ _id: String(users.length), ...user });
      return [users[users.length - 1]];
    },
    findOneAndUpdate: ({ _id }: any, { $set }: any) => ({
      select: async () =>
        Object.assign(users.find((u) => u._id === String(_id)), $set),
    }),
    init: async () => undefined,
  };
  return model;
};

describe('One account per email and mobile', () => {
  let app: INestApplication;
  let users: any[];
  let model: ReturnType<typeof fakeModel>;
  let actor: any;

  beforeEach(async () => {
    actor = { id: 'x', role: 'admin' };
    users = [
      {
        _id: ID,
        fullName: 'Asha',
        email: 'Asha@Example.com', // saved before emails were lowercased
        phoneNumber: '+91 98765-43210',
        role: 'user',
      },
      {
        _id: OTHER_ID,
        fullName: 'Ravi',
        email: 'ravi@example.com',
        phoneNumber: '9876543211',
        role: 'admin',
      },
    ];
    model = fakeModel(users);
    const session = {
      withTransaction: (fn: any) => fn(),
      endSession: async () => undefined,
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        {
          provide: UserService,
          useValue: new UserService(
            { startSession: async () => session } as any,
            model as any,
            null as any,
          ),
        },
      ],
    })
      .overrideGuard(AuthanticationGuard)
      .useValue({
        canActivate: (ctx: any) => {
          ctx.switchToHttp().getRequest().user = actor;
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.useLogger(false);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
  });
  afterEach(() => app.close());

  const fresh = {
    fullName: 'New',
    email: 'new@example.com',
    phoneNumber: '9876500000',
    password: 'long-enough',
    role: 'admin',
  };
  const create = (body: any) =>
    request(app.getHttpServer()).post('/user/create').send({ ...fresh, ...body });
  const update = (id: string, body: any) =>
    request(app.getHttpServer()).patch(`/user/${id}`).send(body);

  it.each([
    { phoneNumber: '9876543210' },
    { phoneNumber: '+919876543210' },
    { phoneNumber: '09876543211' },
    { email: 'asha@example.com' },
    { email: 'RAVI@EXAMPLE.COM' },
  ])('rejects a duplicate: %p', async (body) => {
    const res = await create(body).expect(409);
    expect(res.body.message).toMatch(/^Already registered/);
    expect(users).toHaveLength(2);
  });

  it('stores the normalized email and mobile', async () => {
    await create({ email: 'New@Example.com', phoneNumber: '+91 98765 00000' })
      .expect(201);
    expect(users[2]).toMatchObject({
      email: 'new@example.com',
      phoneNumber: '9876500000',
    });
  });

  it('two requests at once: the unique index gives the same error', async () => {
    model.createError = { code: 11000, keyPattern: { phoneNumber: 1 } };
    const res = await create({}).expect(409);
    expect(res.body.message).toMatch(/^Already registered.*mobile/);
  });

  it('changes the role on the existing account', async () => {
    const { fullName, email, phoneNumber } = users[0];
    await update(ID, { fullName, email, phoneNumber, role: 'admin' }).expect(200);
    expect(users).toHaveLength(2);
    expect(users[0].role).toBe('admin');
  });

  it('keeps the role when an update leaves it out', async () => {
    const { email, phoneNumber } = users[1];
    await update(OTHER_ID, { fullName: 'R', email, phoneNumber }).expect(200);
    expect(users[1].role).toBe('admin');
  });

  it("cannot take another account's email or mobile", async () => {
    const { fullName, email, phoneNumber } = users[1];
    await update(OTHER_ID, { fullName, email: 'ASHA@example.com', phoneNumber })
      .expect(409);
    await update(OTHER_ID, { fullName, email, phoneNumber: '9876543210' })
      .expect(409);
  });

  it('denies regular users', async () => {
    actor = { id: 'x', role: 'user' };
    await create({}).expect(403);
    await update(ID, {}).expect(403);
    await request(app.getHttpServer()).get(`/user/${ID}`).expect(403);
  });

  it('declares unique indexes', () => {
    const unique = UserSchema.indexes().filter(([, o]: any) => o.unique);
    expect(unique.map(([keys]) => Object.keys(keys)[0])).toEqual([
      'email',
      'phoneNumber',
    ]);
  });
});
