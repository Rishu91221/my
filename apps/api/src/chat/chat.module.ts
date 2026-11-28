import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ChatAdminController, ChatPublicController } from './chat.controller';
import { ChatService } from './chat.service';

@Module({
  imports: [AuthModule],
  controllers: [ChatPublicController, ChatAdminController],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
