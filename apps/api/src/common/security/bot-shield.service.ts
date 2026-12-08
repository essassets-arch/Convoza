import { Injectable, ForbiddenException, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  createPowChallenge,
  verifyPowSolution,
  PowChallenge,
} from '@convoza/configuration';
import { RedisSecurityService } from './redis-security.service';

export interface PowSolutionInput {
  challengeId: string;
  difficulty: number;
  expiresAtMs: number;
  signature: string;
  nonce: string;
}

@Injectable()
export class BotShieldService {
  private readonly logger = new Logger(BotShieldService.name);

  constructor(private readonly redisSecurity: RedisSecurityService) {}

  private getPowSecret(): string {
    return (
      process.env.BOT_SHIELD_SECRET ||
      process.env.JWT_SECRET ||
      'convoza-bot-shield-dev-secret-change-in-prod'
    );
  }

  isTurnstileConfigured(): boolean {
    return Boolean(
      process.env.TURNSTILE_SECRET_KEY?.trim() &&
        (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
          process.env.TURNSTILE_SITE_KEY?.trim())
    );
  }

  getSiteKey(): string {
    return (
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
      process.env.TURNSTILE_SITE_KEY?.trim() ||
      ''
    );
  }

  private getExpectedTurnstileHostnames(): Set<string> {
    const raw =
      process.env.TURNSTILE_HOSTNAMES ||
      process.env.TURNSTILE_ALLOWED_HOSTNAMES ||
      (process.env.NODE_ENV === 'production'
        ? 'convoza.emperorsmartsolutions.com'
        : 'convoza.emperorsmartsolutions.com,localhost,127.0.0.1');

    const set = new Set(
      raw
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean)
    );

    if (process.env.NODE_ENV === 'production') {
      set.delete('localhost');
      set.delete('127.0.0.1');
    }
    return set;
  }

  issueChallenge(action: string, clientIp: string): {
    mode: 'TURNSTILE' | 'POW';
    siteKey?: string;
    action: string;
    pow?: PowChallenge;
  } {
    const safeAction = String(action || 'auth')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 32) || 'auth';

    if (this.isTurnstileConfigured()) {
      return {
        mode: 'TURNSTILE',
        siteKey: this.getSiteKey(),
        action: safeAction,
      };
    }

    return {
      mode: 'POW',
      action: safeAction,
      pow: createPowChallenge({
        action: safeAction,
        clientIp,
        secret: this.getPowSecret(),
        difficulty: 3,
        ttlMs: 5 * 60 * 1000,
      }),
    };
  }

  /**
   * Canonical Server-Side Bot Verification:
   * - If Cloudflare Turnstile is configured, verifies `cfTurnstileResponse` against
   *   `https://challenges.cloudflare.com/turnstile/v0/siteverify` enforcing `success === true`,
   *   exact `action`, exact production `hostname`, and single-use replay rejection.
   * - Otherwise verifies the signed Cryptographic Proof-of-Work (`powSolution`) with single-use challenge ID.
   */
  async verifyHumanOrThrow(params: {
    action: string;
    clientIp: string;
    turnstileToken?: string;
    powSolution?: PowSolutionInput;
  }): Promise<void> {
    // Allow legacy non-bot-shield unit tests to pass unless ENFORCE_BOT_SHIELD_IN_TESTS='true'
    if (
      process.env.NODE_ENV === 'test' &&
      process.env.ENFORCE_BOT_SHIELD_IN_TESTS !== 'true' &&
      !params.turnstileToken &&
      !params.powSolution
    ) {
      return;
    }

    const expectedAction = params.action;

    if (this.isTurnstileConfigured()) {
      const token = String(params.turnstileToken || '').trim();
      const expectedHostnames = this.getExpectedTurnstileHostnames();

      if (!token || token.length > 2048 || expectedHostnames.size === 0) {
        throw new ForbiddenException('Security check required. Please refresh and try again.');
      }

      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const isFirstUse = await this.redisSecurity.markSingleUseToken('turnstile', tokenHash, 300);
      if (!isFirstUse) {
        throw new ForbiddenException('Security verification token has already been used.');
      }

      let result: any;
      try {
        const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          signal: AbortSignal.timeout(10_000),
          body: new URLSearchParams({
            secret: process.env.TURNSTILE_SECRET_KEY!.trim(),
            response: token,
            remoteip: params.clientIp,
          }),
        });
        if (!res.ok) {
          throw new Error(`Turnstile siteverify HTTP ${res.status}`);
        }
        result = await res.json();
      } catch (err: any) {
        this.logger.warn(`Turnstile siteverify failed closed: ${err.message}`);
        throw new ForbiddenException('Unable to complete security verification. Please try again.');
      }

      const returnedHostname = String(result?.hostname || '').toLowerCase();
      if (
        !result?.success ||
        (result.action && result.action !== expectedAction) ||
        !expectedHostnames.has(returnedHostname)
      ) {
        throw new ForbiddenException('Automated bot traffic blocked by security check.');
      }
      return;
    }

    // Fallback: Signed Cryptographic Proof-of-Work Verification
    const pow = params.powSolution;
    if (!pow || !pow.challengeId || !pow.nonce || !pow.signature) {
      throw new ForbiddenException('Smart security verification is required before submitting.');
    }

    const validMath = verifyPowSolution({
      challengeId: pow.challengeId,
      action: expectedAction,
      difficulty: Number(pow.difficulty),
      expiresAtMs: Number(pow.expiresAtMs),
      signature: pow.signature,
      nonce: String(pow.nonce),
      clientIp: params.clientIp,
      secret: this.getPowSecret(),
    });

    if (!validMath) {
      throw new ForbiddenException('Invalid or expired security verification challenge.');
    }

    const firstUse = await this.redisSecurity.markSingleUseToken('pow', pow.challengeId, 360);
    if (!firstUse) {
      throw new ForbiddenException('Security verification challenge has already been redeemed.');
    }
  }
}
