import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';
import { ScopeController } from './scope.controller';

@Module({
  imports: [AuthModule, AiModule],
  controllers: [ScopeController],
})
export class ScopeModule {}
