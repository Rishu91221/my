import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { IntegrationStatusController } from './integration-status.controller';

@Module({
  imports: [AuthModule],
  controllers: [IntegrationStatusController],
})
export class IntegrationStatusModule {}
