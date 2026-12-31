import { ExecutionContext, RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { AppController } from 'src/app.controller';
import { IS_PUBLIC_KEY } from 'src/core/decorator';
import { BankAccountController } from 'src/modules/bankAccount/bankAccount.controler';
import { ChargeController } from 'src/modules/charge/charge.controller';
import { CustomerController } from 'src/modules/customer/customer.controller';
import { FundRequestController } from 'src/modules/fund-request/fund-request.controller';
import { NotificationController } from 'src/modules/notification/notification.controller';
import { OutletController } from 'src/modules/outlet/outlet.controller';
import { PayoutController } from 'src/modules/payout/payout.controller';
import { ProductController } from 'src/modules/product/product.controller';
import { ReportController } from 'src/modules/report/report.controller';
import { SseController } from 'src/modules/qrs/qr-sse.controller';
import { QrsController } from 'src/modules/qrs/qrs.controller';
import { StaticsCotroller } from 'src/modules/stastics/stastics.controller';
import { ThreeDQRController } from 'src/modules/three-d-qr/three-d-qr.controller';
import { TransactionController } from 'src/modules/transaction/transaction.controller';
import { UploadController } from 'src/modules/upload/upload.controller';
import { UserController } from 'src/modules/user/user.controller';
import { VerificationController } from 'src/modules/verification/verification.controller';
import { WalletController } from 'src/modules/wallet/wallet.controller';
import { AuthController } from './auth.controller';
import { AuthanticationGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import {
  ExportLogInterceptor,
  loggedExportName,
} from 'src/modules/export-log/export-log';

const controllers: any[] = [
  AppController,
  AuthController,
  BankAccountController,
  ChargeController,
  CustomerController,
  FundRequestController,
  NotificationController,
  OutletController,
  PayoutController,
  ProductController,
  QrsController,
  ReportController,
  SseController,
  StaticsCotroller,
  ThreeDQRController,
  TransactionController,
  UploadController,
  UserController,
  VerificationController,
  WalletController,
];

/** Reachable without signing in. Adding a route here must be a decision. */
const PUBLIC = [
  'GET /', // AppController
  'GET /', // VerificationController
  'GET /auth/send-otp',
  'GET /auth/send-otp-qr',
  'GET /auth/verify-otp',
  'POST /auth/signIn', // checks the password itself
  'POST /auth/verify-email-otp',
  'POST /auth/verify-otp-login',
  'GET /payout/status/:transactionId',
  'POST /payout',
  'POST /payout/webhook',
  'GET /qr/callback',
  'PATCH /qr/scan-qr',
  'POST /qr/status/:token',
  'POST /qr/verify-qr',
  'GET /sse/events', // a heartbeat without data
];

const ADMIN_ONLY = [
  'POST /bank',
  'GET /bank',
  'GET /bank/accounts',
  'GET /bank/account/:id',
  'PATCH /bank/account/:id',
  'DELETE /bank/account/:id',
  'POST /bank/recharge-wallet',
  'GET /customers/export',
  'GET /reports/export',
  'GET /fund-requests',
  'POST /fund-requests',
  'GET /fund-requests/bank-details',
  'GET /fund-requests/:requestId/receipt',
  'POST /fund-requests/:requestId/approve',
  'POST /fund-requests/:requestId/reject',
  'GET /qr/financial-statistics',
  'GET /qr/orders/export',
  'GET /qr/orders/:orderId/history/export',
  'POST /qr/export-order-qrs',
  'GET /transactions/by-user',
  'GET /transactions/export',
  'POST /user/create',
  'GET /user',
  'PATCH /user/:userId',
  'DELETE /user/:userId',
  'GET /user/:userId',
  'GET /user/user-details',
];

const LOGGED_EXPORTS = [
  'GET /customers/export',
  'GET /qr/orders/:orderId/history/export',
  'GET /qr/orders/export',
  'GET /reports/export',
  'GET /transactions/export',
  'POST /qr/export-order-qrs',
];

const guard = new RolesGuard(new Reflector());
const routes = controllers.flatMap((controller) => {
  const base = Reflect.getMetadata(PATH_METADATA, controller);
  return Object.getOwnPropertyNames(controller.prototype)
    .filter((name) => name !== 'constructor')
    .map((name) => controller.prototype[name])
    .filter((handler) => Reflect.hasMetadata(PATH_METADATA, handler))
    .map((handler) => {
      const path = [base, Reflect.getMetadata(PATH_METADATA, handler)]
        .join('/')
        .replace(/\/+/g, '/')
        .replace(/^\/?/, '/')
        .replace(/(.)\/$/, '$1');
      const method = Reflect.getMetadata(METHOD_METADATA, handler) ?? 0;
      const guards = [
        ...(Reflect.getMetadata(GUARDS_METADATA, controller) ?? []),
        ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? []),
      ];
      const allows = (role?: string) =>
        guard.canActivate({
          getHandler: () => handler,
          getClass: () => controller,
          switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
        } as unknown as ExecutionContext);
      return {
        name: `${RequestMethod[method]} ${path}`,
        needsLogin:
          guards.includes(AuthanticationGuard) &&
          !Reflect.getMetadata(IS_PUBLIC_KEY, handler),
        logsExport: loggedExportName(handler) !== undefined,
        checksRole: guards.includes(RolesGuard),
        allows,
      };
    });
});

it('only the listed routes work without signing in', () => {
  const open = routes.filter((r) => !r.needsLogin).map((r) => r.name);
  expect(open.sort()).toEqual([...PUBLIC].sort());
});

it('the role check lets public routes through without a user', () => {
  const blocked = routes.filter(
    (r) => !r.needsLogin && r.checksRole && !r.allows(undefined),
  );
  expect(blocked.map((r) => r.name)).toEqual([]);
});

it('every signed-in route checks the role', () => {
  const unchecked = routes.filter((r) => r.needsLogin && !r.checksRole);
  expect(unchecked.map((r) => r.name)).toEqual([]);
});

it.each(ADMIN_ONLY)('%s: admins only', (name) => {
  const route = routes.find((r) => r.name === name);
  expect(route.needsLogin && route.checksRole).toBe(true);
  expect(route.allows('user')).toBe(false);
  expect(route.allows(undefined)).toBe(false);
  expect(route.allows('admin')).toBe(true);
});

it('every export is logged', () => {
  const logged = routes.filter((r) => r.logsExport).map((r) => r.name);
  expect(logged.sort()).toEqual([...LOGGED_EXPORTS].sort());
  expect(routes.filter((r) => /export/.test(r.name) && !r.logsExport)).toEqual(
    [],
  );
});

describe('export log', () => {
  const context = (handler: object) =>
    ({
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'a1', email: 'admin@example.com', role: 'admin' },
          params: {},
          query: { city: 'Noida' },
          ip: '10.0.0.1',
        }),
      }),
    }) as unknown as ExecutionContext;
  const next = { handle: jest.fn() };
  beforeEach(() => next.handle.mockClear());

  it('saves who exported what before the export runs', async () => {
    const create = jest.fn();
    const log = new ExportLogInterceptor(new Reflector(), { create } as any);
    const { exportCustomers, getCustomers } = CustomerController.prototype;
    await log.intercept(context(getCustomers), next);
    expect(create).not.toHaveBeenCalled();
    await log.intercept(context(exportCustomers), next);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        export: 'Customers',
        userId: 'a1',
        filters: { city: 'Noida' },
      }),
    );
    expect(next.handle).toHaveBeenCalledTimes(2);
  });

  it('no log, no export', async () => {
    const create = jest.fn().mockRejectedValue(new Error('db down'));
    const log = new ExportLogInterceptor(new Reflector(), { create } as any);
    await expect(
      log.intercept(
        context(CustomerController.prototype.exportCustomers),
        next,
      ),
    ).rejects.toThrow('db down');
    expect(next.handle).not.toHaveBeenCalled();
  });
});
