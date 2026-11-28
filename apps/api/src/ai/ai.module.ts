import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AiController } from './ai.controller';
import { AiPublicController } from './ai-public.controller';
import { AnthropicProvider, priceFromEnv } from './anthropic.provider';
import { AI_PROVIDER, AiService, UnconfiguredProvider } from './ai.service';

@Module({
  imports: [AuthModule],
  controllers: [AiController, AiPublicController],
  providers: [
    AiService,
    {
      provide: AI_PROVIDER,
      useFactory: () => {
        const key = process.env.ANTHROPIC_API_KEY;
        const model = process.env.AI_MODEL;
        return key && model ? new AnthropicProvider(key, model, priceFromEnv()) : new UnconfiguredProvider();
      },
    },
  ],
  exports: [AiService],
})
export class AiModule {}
