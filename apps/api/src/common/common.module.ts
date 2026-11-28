import { Global, Module } from '@nestjs/common';
import { ConfigToken } from '../config.token';
import { Env, loadEnv } from '../config';
import { AuditService } from './audit.service';
import { PublicTenantService } from './public-tenant.service';
import { RateLimitService } from './rate-limit.service';

@Global()
@Module({
  providers: [
    { provide: ConfigToken, useFactory: (): Env => loadEnv() },
    RateLimitService,
    AuditService,
    PublicTenantService,
  ],
  exports: [ConfigToken, RateLimitService, AuditService, PublicTenantService],
})
export class CommonModule {}
