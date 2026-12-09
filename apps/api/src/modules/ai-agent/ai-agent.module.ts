import { Module } from '@nestjs/common';
import { AiAgentController } from './ai-agent.controller';
import { AiAgentService } from './ai-agent.service';
import { InboxModule } from '../inbox/inbox.module';
import { TalkNexBridgeModule } from '../talknex-bridge/talknex-bridge.module';

@Module({
  imports: [InboxModule, TalkNexBridgeModule],
  controllers: [AiAgentController],
  providers: [AiAgentService],
  exports: [AiAgentService],
})
export class AiAgentModule {}
