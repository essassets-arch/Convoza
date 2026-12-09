import { Module } from '@nestjs/common';
import { CallsController } from './calls.controller';
import { CallsService } from './calls.service';
import { InboxModule } from '../inbox/inbox.module';
import { TalkNexBridgeModule } from '../talknex-bridge/talknex-bridge.module';

@Module({
  imports: [InboxModule, TalkNexBridgeModule],
  controllers: [CallsController],
  providers: [CallsService],
  exports: [CallsService],
})
export class CallsModule {}
