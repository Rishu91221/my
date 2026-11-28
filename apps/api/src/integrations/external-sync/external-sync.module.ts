import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { OAuthModule } from '../oauth/oauth.module';
import { ExternalSyncController } from './external-sync.controller';
import { ExternalSyncService } from './external-sync.service';

@Module({
  imports: [AuthModule, OAuthModule],
  controllers: [ExternalSyncController],
  providers: [ExternalSyncService],
  exports: [ExternalSyncService],
})
export class ExternalSyncModule {}
