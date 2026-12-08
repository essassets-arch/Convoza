import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RedisSecurityService } from './redis-security.service';
import { BotShieldService } from './bot-shield.service';
import { SecurityAuditService } from './security-audit.service';
import { CsrfGuard } from '../guards/csrf.guard';

@Global()
@Module({
  providers: [
    RedisSecurityService,
    BotShieldService,
    SecurityAuditService,
    CsrfGuard,
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
  ],
  exports: [RedisSecurityService, BotShieldService, SecurityAuditService, CsrfGuard],
})
export class SecurityModule {}
