import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import { AppModule } from './app.module';
import { loadEnv } from './config';
import { AllExceptionsFilter } from './infra/monitoring/all-exceptions.filter';
import { requestContext } from './infra/monitoring/request-context.middleware';
import { csrfGuard } from './security/csrf.middleware';

async function bootstrap() {
  // Fail fast on bad configuration, before the server accepts traffic.
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Request ids and one log line per request, for the platform's log collector.
  app.use(requestContext);
  // Same 1 MB ceiling the old save route enforced. Signed webhooks are checked over the raw bytes, so keep them.
  app.use(json({ limit: '1mb', verify: (req, _res, buf) => { (req as unknown as { rawBody?: Buffer }).rawBody = buf; } }));
  // Behind Render's proxy, trust one hop so req.ip is the real client for rate limits and audit.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  // Section 22: a state-changing request that carries a session cookie must come from an allowed origin.
  app.use(csrfGuard(env.WEB_ORIGIN.split(',').map((o) => o.trim())));
  // Every error is logged once, and server errors send a Telegram alert. Details never reach the browser.
  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableCors({
    origin: env.WEB_ORIGIN.split(',').map((o) => o.trim()),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });
  app.setGlobalPrefix('v1'); // versioned API, per blueprint section 28
  app.enableShutdownHooks();

  await app.listen(env.PORT, '0.0.0.0');
  console.log(`Nova API listening on :${env.PORT}`);
}

bootstrap();
