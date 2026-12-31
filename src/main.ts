import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import { ConfigService } from '@nestjs/config';
import { LoggerService } from './providers/logger/logger.service';
import { TransformResponseInterceptor } from './core/interceptors';

const isProduction =
  process.env.NODE_ENV === 'production' || process.env.IS_PROD === 'true';

const PROD_ORIGINS = [
  'https://cashtoken.siripay.co',
  'https://super.admin.siripay.co',
  'https://api.astral.budgetree.in',
  'https://astral.budgetree.in',
];

const DEV_ORIGINS = [
  'http://localhost:8000',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
];

const normalize = (url: string) => url.trim().replace(/\/+$/, '').toLowerCase();

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const logger = app.get(LoggerService);

  try {
    const configService = app.get(ConfigService);

    // Behind nginx / a load balancer: needed so rate limiting sees the real
    // client IP instead of the proxy. Set TRUST_PROXY to the number of hops.
    app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
    app.disable('x-powered-by');

    // Security headers. This is a JSON API (no Swagger UI), so the CSP is
    // strict in every environment.
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'none'"],
            frameAncestors: ["'none'"],
            baseUri: ["'none'"],
            formAction: ["'none'"],
          },
        },
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
        referrerPolicy: { policy: 'no-referrer' },
      }),
    );

    // Bodies are small JSON; cap size to stop memory-exhaustion requests.
    app.use(json({ limit: '100kb' }));
    app.use(urlencoded({ extended: false, limit: '100kb' }));
    app.use(cookieParser());

    const clientUrls = (process.env.CLIENT_URL || '')
      .split(',')
      .map((url) => url.trim())
      .filter(Boolean);

    const allowedOrigins = new Set(
      [
        ...PROD_ORIGINS,
        ...(isProduction ? [] : DEV_ORIGINS),
        ...clientUrls,
      ].map(normalize),
    );

    app.enableCors({
      origin: (origin, callback) => {
        // Non-browser clients (curl, server-to-server, payout webhooks) send no Origin.
        if (!origin) return callback(null, true);

        const normalizedOrigin = normalize(origin);
        const isAllowed =
          allowedOrigins.has(normalizedOrigin) ||
          // HTTPS only for wildcard company subdomains
          /^https:\/\/([a-z0-9-]+\.)*siripay\.co$/.test(normalizedOrigin) ||
          /^https:\/\/([a-z0-9-]+\.)*budgetree\.in$/.test(normalizedOrigin) ||
          (!isProduction &&
            /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(
              normalizedOrigin,
            ));

        if (isAllowed) return callback(null, true);
        logger.warn(`Blocked by CORS: ${origin}`);
        return callback(null, false);
      },
      methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
      credentials: true,
      optionsSuccessStatus: 204,
      maxAge: 600,
    });

    // whitelist: drop any body/query field a DTO does not declare, which
    // blocks mass-assignment and operator injection into Mongo queries.
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidUnknownValues: false,
        stopAtFirstError: true,
      }),
    );
    app.useGlobalInterceptors(new TransformResponseInterceptor());

    app.setGlobalPrefix('/api/v1');

    // Swagger / API docs are intentionally not mounted in any environment.

    app.enableShutdownHooks();
    await app.listen(configService.get('APP.APP_PORT') || 3000);

    logger.log(
      `Application is running on port ${configService.get('APP.APP_PORT')}`,
    );
  } catch (error) {
    logger.error('Error starting the application:', error);
    process.exit(1);
  }
}
bootstrap();
