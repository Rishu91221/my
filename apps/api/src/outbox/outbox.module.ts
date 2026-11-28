import { Module } from '@nestjs/common';
import type { Env } from '../config';
import { ConfigToken } from '../config.token';
import { EMAIL_PROVIDER, EmailProvider, UnconfiguredEmailProvider } from './email.provider';
import { OutboxService } from './outbox.service';
import { ResendEmailProvider } from './resend.provider';

@Module({
  providers: [
    OutboxService,
    {
      provide: EMAIL_PROVIDER,
      inject: [ConfigToken],
      useFactory: (env: Env): EmailProvider =>
        env.RESEND_API_KEY && env.EMAIL_FROM ? new ResendEmailProvider(env.RESEND_API_KEY, env.EMAIL_FROM) : new UnconfiguredEmailProvider(),
    },
  ],
  exports: [OutboxService],
})
export class OutboxModule {}
