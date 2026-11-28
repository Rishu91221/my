import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadEnv } from './config';

async function bootstrap() {
  loadEnv();
  process.env.WORKER_ENABLED = 'true';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  await app.init();
  await new Promise(() => undefined);
}

bootstrap().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Worker failed to start');
  process.exit(1);
});
