import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NurtureController } from './nurture.controller';
import { NurtureService } from './nurture.service';

@Module({
  imports: [AuthModule],
  controllers: [NurtureController],
  providers: [NurtureService],
  exports: [NurtureService],
})
export class NurtureModule {}
