import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrivacyAdminController, PrivacyPublicController } from './privacy.controller';
import { PrivacyService } from './privacy.service';

@Module({
  imports: [AuthModule],
  controllers: [PrivacyPublicController, PrivacyAdminController],
  providers: [PrivacyService],
  exports: [PrivacyService],
})
export class PrivacyModule {}
