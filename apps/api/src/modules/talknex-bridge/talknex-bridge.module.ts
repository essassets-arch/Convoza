import { Module } from '@nestjs/common';
import { InboxModule } from '../inbox/inbox.module';
import {
  TalkNexBridgeController,
  TalkNexWebhookController,
} from './talknex-bridge.controller';
import { TalkNexBridgeService } from './talknex-bridge.service';

@Module({
  imports: [InboxModule],
  controllers: [TalkNexBridgeController, TalkNexWebhookController],
  providers: [TalkNexBridgeService],
  exports: [TalkNexBridgeService],
})
export class TalkNexBridgeModule {}
