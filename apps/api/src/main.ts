import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { RedisSecurityService } from './common/security/redis-security.service';
import {
  ADMIN_ACCESS_COOKIE,
  WORKSPACE_ACCESS_COOKIE,
} from './common/security/cookie-auth.util';
import { APP_CONFIG } from '@convoza/configuration';

async function bootstrap() {
  const logger = new Logger('CONVOZA-Bootstrap');
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (
      !process.env.JWT_SECRET ||
      process.env.JWT_SECRET.length < 24 ||
      process.env.JWT_SECRET.includes('dev-only')
    ) {
      throw new Error('FATAL: JWT_SECRET must be a strong >=24-char secret in production.');
    }
    if (
      !process.env.CREDENTIALS_ENCRYPTION_KEY ||
      process.env.CREDENTIALS_ENCRYPTION_KEY.length < 24
    ) {
      throw new Error('FATAL: CREDENTIALS_ENCRYPTION_KEY must be >=24 chars in production.');
    }
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  // Hide Express framework banner & enforce explicit request payload size bounds (DoS protection)
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '2mb' });
  app.useBodyParser('urlencoded', { limit: '2mb', extended: true });

  // Exact verified reverse proxy hop count (Host Nginx + Docker Nginx = 2 hops; ignores spoofed leftmost XFF!)
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 2);
  app.set('trust proxy', trustProxyHops);

  // Parse HttpOnly session & signed CSRF cookies
  app.use(cookieParser());

  // Production Security Headers (HSTS, NoSniff, Frameguard, Referrer-Policy)
  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      hsts: isProd
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  // Distributed Redis Public-Endpoint Flood Shield (governs anonymous/unauthenticated traffic;
  // authenticated requests are governed per-user by JwtAuthGuard's weighted token bucket,
  // and forged/invalid tokens are charged to this IP bucket inside JwtAuthGuard on 401 failure)
  const redisSecurity = app.get(RedisSecurityService);
  app.use(async (req: any, res: any, next: any) => {
    const path = String(req.originalUrl || req.url || '').split('?')[0];
    if (
      path.startsWith('/api/v1/webhooks') ||
      path.startsWith('/api/v1/health') ||
      path.startsWith('/api/v1/auth/login') ||
      path.startsWith('/api/v1/auth/register') ||
      path.startsWith('/api/v1/auth/forgot-password') ||
      path.startsWith('/api/v1/auth/reset-password') ||
      path.startsWith('/api/v1/auth/2fa/verify-login') ||
      path.startsWith('/api/v1/auth/bot-challenge')
    ) {
      return next();
    }

    const hasAuthCredential = Boolean(
      req.cookies?.[WORKSPACE_ACCESS_COOKIE] ||
        req.cookies?.[ADMIN_ACCESS_COOKIE] ||
        req.headers?.['authorization'] ||
        req.headers?.['x-api-key']
    );
    if (hasAuthCredential) {
      return next();
    }

    try {
      const clientIp = redisSecurity.getTrustedClientIp(req);
      await redisSecurity.consumePublicEndpointLimit(clientIp, res);
      return next();
    } catch (err: any) {
      const status = typeof err?.getStatus === 'function' ? err.getStatus() : 429;
      const resp = typeof err?.getResponse === 'function' ? err.getResponse() : {};
      return res.status(status).json({
        success: false,
        error: {
          code: resp?.code || 'TOO_MANY_REQUESTS',
          message: resp?.message || 'Too many requests. Please wait before retrying.',
        },
      });
    }
  });

  // Compression for high performance responses (skip tiny payloads < 1 KB)
  app.use(compression({ threshold: 1024, level: 6 }));

  // Strict CORS Configuration
  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS ||
    'https://convoza.emperorsmartsolutions.com,http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:4000'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || !isProd) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CONVOZA CORS policy'), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Organization-Id',
      'X-Api-Key',
      'X-Auth-Surface',
    ],
    credentials: true,
  });

  // Global API Prefix
  app.setGlobalPrefix('api/v1');

  // Strict Mass-Assignment Guard (whitelist + forbidNonWhitelisted rejects injected fields like isSuperAdmin)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    })
  );

  // Global Filters & Interceptors
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  // Disable public Swagger OpenAPI schema exploration in production unless explicitly enabled
  if (!isProd || process.env.ENABLE_PUBLIC_SWAGGER === 'true') {
    const config = new DocumentBuilder()
      .setTitle('CONVOZA API — Emperor Smart Solutions')
      .setDescription(
        'Official WhatsApp Business Cloud API v20.0 SaaS REST Engine by Emperor Smart Solutions.'
      )
      .setVersion('3.0.0')
      .addBearerAuth()
      .addApiKey({ type: 'apiKey', name: 'x-api-key', in: 'header' }, 'ApiKeyAuth')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document, {
      customSiteTitle: 'CONVOZA API Documentation',
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }

  const port = process.env.PORT || APP_CONFIG.DEFAULT_PORT;
  await app.listen(port, '0.0.0.0');

  logger.log(`=======================================================`);
  logger.log(` CONVOZA Backend API Server running on port ${port}`);
  logger.log(` Security Fortress Level-5 Active (Prod=${isProd})`);
  logger.log(`=======================================================`);
}

bootstrap();
