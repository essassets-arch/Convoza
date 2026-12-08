import { Module } from '@nestjs/common';
import { WebhooksService } from './webhooks.service';
import { WebhooksController } from './webhooks.controller';
import { InboxModule } from '../inbox/inbox.module';
import { AutomationsModule } from '../automations/automations.module';
import { AiAgentModule } from '../ai-agent/ai-agent.module';
import { ConnectorsModule } from '../connectors/connectors.module';
import { Wave3GrowthModule } from '../wave3-growth/wave3-growth.module';
import { TalkNexBridgeModule } from '../talknex-bridge/talknex-bridge.module';

@Module({
  imports: [
    InboxModule,
    AutomationsModule,
    AiAgentModule,
    ConnectorsModule,
    Wave3GrowthModule,
    TalkNexBridgeModule,
  ],
  controllers: [WebhooksController],
  providers: [WebhooksService],
  exports: [WebhooksService],
})
export class WebhooksModule {}
