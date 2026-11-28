import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FinanceController, FinanceSalesController } from './finance.controller';
import { FinanceService } from './finance.service';

@Module({
  imports: [AuthModule],
  controllers: [FinanceSalesController, FinanceController],
  providers: [FinanceService],
})
export class FinanceModule {}
