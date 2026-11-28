import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReusableController } from './reusable.controller';
import { ReusableService } from './reusable.service';

@Module({
  imports: [AuthModule],
  controllers: [ReusableController],
  providers: [ReusableService],
  exports: [ReusableService],
})
export class ReusableModule {}
