import { Global, Module } from '@nestjs/common';
import { SpamShieldService } from './spam-shield.service';

@Global()
@Module({
  providers: [SpamShieldService],
  exports: [SpamShieldService],
})
export class SpamShieldModule {}
