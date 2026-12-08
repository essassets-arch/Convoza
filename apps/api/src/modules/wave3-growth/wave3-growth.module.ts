import { Module } from '@nestjs/common';
import { Wave3GrowthController } from './wave3-growth.controller';
import { Wave3GrowthService } from './wave3-growth.service';
import { InboxModule } from '../inbox/inbox.module';

@Module({
  imports: [InboxModule],
  controllers: [Wave3GrowthController],
  providers: [Wave3GrowthService],
  exports: [Wave3GrowthService],
})
export class Wave3GrowthModule {}
