import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CompletionController } from './completion.controller';
import { CompletionService } from './completion.service';

@Module({
  imports: [AuthModule],
  controllers: [CompletionController],
  providers: [CompletionService],
})
export class CompletionModule {}
