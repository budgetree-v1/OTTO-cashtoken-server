import { Controller, Get, INestApplication, Req, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import { AuthService } from './auth.service';
import { AuthanticationGuard } from './guards/jwt-auth.guard';
import { JwtStrategy } from './strategy/jwt.strategy';

const SECRET = 'test-secret';
const users = {
  asha: { _id: 'asha', email: 'asha@example.com', role: 'admin' },
  ravi: { _id: 'ravi', email: 'ravi@example.com', role: 'admin' },
};

@UseGuards(AuthanticationGuard)
@Controller('me')
class MeController {
  @Get()
  me(@Req() { user }: any) {
    return { email: user.email };
  }
}

describe('whose login a request uses', () => {
  let app: INestApplication;
  let url: string;
  const previous = process.env.JWT_SECRET;
  const jwt = new JwtService({ secret: SECRET });
  const asha = jwt.sign({ id: 'asha' });
  const ravi = jwt.sign({ id: 'ravi' });

  beforeAll(async () => {
    process.env.JWT_SECRET = SECRET;
    const module = await Test.createTestingModule({
      controllers: [MeController],
      providers: [
        JwtStrategy,
        {
          provide: AuthService,
          useValue: { validateSession: async (id: string) => users[id] },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use(cookieParser());
    await app.listen(0, '127.0.0.1');
    url = `http://127.0.0.1:${app.getHttpServer().address().port}/me`;
  });

  afterAll(async () => {
    await app?.close();
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const get = async (headers: Record<string, string>) => {
    const response = await fetch(url, { headers });
    return response.ok ? (await response.json()).email : response.status;
  };

  it('the token wins over the cookie of an earlier login', async () => {
    expect(
      await get({
        authorization: `Bearer ${asha}`,
        cookie: `access-token=${ravi}`,
      }),
    ).toBe('asha@example.com');
  });

  it.each([{}, { authorization: 'Bearer undefined' }])(
    'uses the cookie when there is no token: %j',
    async (headers) => {
      expect(await get({ ...headers, cookie: `access-token=${ravi}` })).toBe(
        'ravi@example.com',
      );
    },
  );

  it('rejects a request without a login', async () => {
    expect(await get({})).toBe(401);
  });
});
