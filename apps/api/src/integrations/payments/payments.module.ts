import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { SalesModule } from '../../sales/sales.module';
import { RazorpayController } from './razorpay.controller';
import { RazorpayService } from './razorpay.service';

@Module({ imports: [AuthModule, SalesModule], controllers: [RazorpayController], providers: [RazorpayService] })
export class PaymentsModule {}
