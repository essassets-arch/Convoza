import {
  Injectable,
  Logger,
  OnModuleDestroy,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import Redis from 'ioredis';
import {
  RateLimiterRedis,
  RateLimiterMemory,
  RateLimiterAbstract,
  RateLimiterRes,
} from 'rate-limiter-flexible';
import * as net from 'net';

@Injectable()
export class RedisSecurityService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisSecurityService.name);
  private redis: Redis | null = null;
  private isRedisHealthy = false;

  // Limiters
  private loginIpEmailLimiter!: RateLimiterAbstract;
  private loginEmailGlobalLimiter!: RateLimiterAbstract;
  private loginIpSprayLimiter!: RateLimiterAbstract;
  private loginSubnet24Limiter!: RateLimiterAbstract;
  private registerIpLimiter!: RateLimiterAbstract;
  private forgotPassLimiter!: RateLimiterAbstract;
  private totpVerifyLimiter!: RateLimiterAbstract;
  private apiWeightedBucket!: RateLimiterAbstract;
  private publicEndpointLimiter!: RateLimiterAbstract;

  // Fallback in-memory single-use token & progressive tier maps when Redis is unavailable
  private readonly localNonceStore = new Map<string, number>();
  private readonly localPenaltyTiers = new Map<string, { tier: number; expiresAt: number }>();
  private cleanupTimer?: NodeJS.Timeout;

  constructor() {
    this.initRedisAndLimiters();
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [k, exp] of this.localNonceStore.entries()) {
        if (exp <= now) this.localNonceStore.delete(k);
      }
      for (const [k, val] of this.localPenaltyTiers.entries()) {
        if (val.expiresAt <= now) this.localPenaltyTiers.delete(k);
      }
    }, 60_000);
    this.cleanupTimer.unref();
  }

  private initRedisAndLimiters(): void {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      try {
        this.redis = new Redis(redisUrl, {
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 3000,
          retryStrategy: (times) => Math.min(times * 500, 5000),
        });

        this.redis.on('ready', () => {
          this.isRedisHealthy = true;
          this.logger.log('Distributed Redis Security Store connected and ready.');
        });
        this.redis.on('error', (err) => {
          this.isRedisHealthy = false;
          this.logger.warn(`Redis connection degraded (using insurance fallback): ${err.message}`);
        });
      } catch (err: any) {
        this.logger.warn(`Redis initialization skipped: ${err.message}`);
        this.redis = null;
      }
    }

    const createLimiter = (opts: {
      keyPrefix: string;
      points: number;
      duration: number;
      blockDuration?: number;
      insurancePoints?: number;
    }): RateLimiterAbstract => {
      const memFallback = new RateLimiterMemory({
        keyPrefix: `${opts.keyPrefix}:mem`,
        points: opts.insurancePoints ?? opts.points,
        duration: opts.duration,
        blockDuration: opts.blockDuration ?? 0,
      });

      if (this.redis) {
        return new RateLimiterRedis({
          storeClient: this.redis,
          keyPrefix: opts.keyPrefix,
          points: opts.points,
          duration: opts.duration,
          blockDuration: opts.blockDuration ?? 0,
          insuranceLimiter: memFallback,
        });
      }
      return memFallback;
    };

    // 1. Login Composite Armor (FAIL-CLOSED via tight insurance limiter)
    this.loginIpEmailLimiter = createLimiter({
      keyPrefix: 'rl:login:ip_email',
      points: 5,
      duration: 15 * 60,
      blockDuration: 15 * 60,
      insurancePoints: 4,
    });

    this.loginEmailGlobalLimiter = createLimiter({
      keyPrefix: 'rl:login:email_global',
      points: 15,
      duration: 60 * 60,
      blockDuration: 30 * 60,
      insurancePoints: 10,
    });

    this.loginIpSprayLimiter = createLimiter({
      keyPrefix: 'rl:login:ip_spray',
      points: 30,
      duration: 15 * 60,
      blockDuration: 30 * 60,
      insurancePoints: 15,
    });

    this.loginSubnet24Limiter = createLimiter({
      keyPrefix: 'rl:login:subnet24',
      points: 60,
      duration: 15 * 60,
      blockDuration: 30 * 60,
      insurancePoints: 30,
    });

    // 2. Register, Forgot Password & TOTP 2FA Limiters
    this.registerIpLimiter = createLimiter({
      keyPrefix: 'rl:register:ip',
      points: 5,
      duration: 15 * 60,
      blockDuration: 15 * 60,
      insurancePoints: 3,
    });

    this.forgotPassLimiter = createLimiter({
      keyPrefix: 'rl:forgot:ip_email',
      points: 3,
      duration: 15 * 60,
      blockDuration: 15 * 60,
      insurancePoints: 3,
    });

    this.totpVerifyLimiter = createLimiter({
      keyPrefix: 'rl:totp:user',
      points: 5,
      duration: 10 * 60,
      blockDuration: 15 * 60,
      insurancePoints: 5,
    });

    // 3. Weighted Authenticated API Token Bucket & Public Endpoint Limiter
    this.apiWeightedBucket = createLimiter({
      keyPrefix: 'rl:api:bucket',
      points: 600,
      duration: 60,
    });

    this.publicEndpointLimiter = createLimiter({
      keyPrefix: 'rl:public:ip',
      points: 120,
      duration: 60,
    });
  }

  /**
   * Safe Client IP Extraction:
   * NEVER trusts raw client-supplied leftmost X-Forwarded-For headers (prevents spoofing bypass!).
   * Relies on Express `req.ip` computed from configured `trust proxy` hops (or Cloudflare's verified CF-Connecting-IP when explicitly locked behind Cloudflare).
   */
  getTrustedClientIp(req: Request): string {
    if (process.env.TRUST_CF_CONNECTING_IP === 'true') {
      const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
      if (cfIp && net.isIP(cfIp)) {
        return cfIp.replace(/^::ffff:/i, '');
      }
    }

    const expressIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
    return String(expressIp).replace(/^::ffff:/i, '').trim() || '127.0.0.1';
  }

  getIpv4Subnet24(ip: string): string {
    const clean = ip.replace(/^::ffff:/i, '');
    if (net.isIPv4(clean)) {
      const parts = clean.split('.');
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
    return clean;
  }

  /**
   * Verifies if an IP matches an allowlist entry (exact IP or IPv4 CIDR such as 203.0.113.0/24)
   */
  isIpAllowed(clientIp: string, allowedList: string[]): boolean {
    if (!Array.isArray(allowedList) || allowedList.length === 0) return true;
    const cleanClient = clientIp.replace(/^::ffff:/i, '').trim();

    for (const entry of allowedList) {
      const rule = String(entry || '').trim();
      if (!rule) continue;
      if (rule === '*' || rule === cleanClient) return true;

      if (rule.includes('/') && net.isIPv4(cleanClient)) {
        const [netAddr, prefixStr] = rule.split('/');
        const prefix = Number(prefixStr);
        if (net.isIPv4(netAddr) && prefix >= 0 && prefix <= 32) {
          const ipToInt = (addr: string) =>
            addr.split('.').reduce((acc, oct) => ((acc << 8) + Number(oct)) >>> 0, 0);
          const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
          if ((ipToInt(cleanClient) & mask) === (ipToInt(netAddr) & mask)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  applyRateLimitHeaders(res: Response | undefined, rlRes: RateLimiterRes, maxPoints: number): void {
    if (!res || typeof res.setHeader !== 'function') return;
    const retrySec = Math.max(1, Math.ceil((rlRes.msBeforeNext || 1000) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    res.setHeader('X-RateLimit-Limit', String(maxPoints));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, rlRes.remainingPoints ?? 0)));
    res.setHeader(
      'X-RateLimit-Reset',
      String(Math.ceil((Date.now() + (rlRes.msBeforeNext || 1000)) / 1000))
    );
  }

  private throwTooManyRequests(
    res: Response | undefined,
    rlErr: any,
    maxPoints: number,
    customMessage?: string
  ): never {
    const rlRes: RateLimiterRes =
      rlErr && typeof rlErr.msBeforeNext === 'number'
        ? rlErr
        : ({ msBeforeNext: 60_000, remainingPoints: 0 } as RateLimiterRes);
    this.applyRateLimitHeaders(res, rlRes, maxPoints);
    const retrySec = Math.max(1, Math.ceil(rlRes.msBeforeNext / 1000));

    throw new HttpException(
      {
        code: 'TOO_MANY_REQUESTS',
        message:
          customMessage ||
          `Too many attempts. Please wait ${retrySec} seconds before trying again.`,
        retryAfterSeconds: retrySec,
      },
      HttpStatus.TOO_MANY_REQUESTS
    );
  }

  /**
   * Determines whether Login must require an adaptive Bot Shield challenge (after >= 2 failed attempts on IP+Email or Email)
   */
  async shouldRequireLoginChallenge(clientIp: string, emailNorm: string): Promise<boolean> {
    try {
      const [ipEmailState, emailState] = await Promise.all([
        this.loginIpEmailLimiter.get(`${clientIp}:${emailNorm}`),
        this.loginEmailGlobalLimiter.get(emailNorm),
      ]);
      if ((ipEmailState?.consumedPoints ?? 0) >= 2) return true;
      if ((emailState?.consumedPoints ?? 0) >= 3) return true;
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Pre-login check: rejects immediately if IP+Email, global Email, IP spray, or /24 subnet is currently locked out.
   */
  async assertLoginNotBlocked(clientIp: string, emailNorm: string, res?: Response): Promise<void> {
    const ipEmailKey = `${clientIp}:${emailNorm}`;
    const subnetKey = this.getIpv4Subnet24(clientIp);

    // Check progressive penalty box first (15m -> 1h -> 24h)
    const penaltySeconds = await this.getActivePenaltySeconds(ipEmailKey);
    if (penaltySeconds > 0) {
      this.throwTooManyRequests(
        res,
        { msBeforeNext: penaltySeconds * 1000, remainingPoints: 0 },
        5,
        `Account login temporarily locked from this network due to repeated failed attempts. Try again in ${Math.ceil(penaltySeconds / 60)} minute(s).`
      );
    }

    const checks: Array<{ state: RateLimiterRes | null; max: number; msg?: string }> = [
      {
        state: await this.loginIpEmailLimiter.get(ipEmailKey),
        max: 5,
        msg: 'Too many failed sign-in attempts. Please wait 15 minutes before retrying.',
      },
      {
        state: await this.loginEmailGlobalLimiter.get(emailNorm),
        max: 15,
        msg: 'This account has received too many failed sign-in attempts across multiple networks. Please wait 30 minutes or reset your password.',
      },
      {
        state: await this.loginIpSprayLimiter.get(clientIp),
        max: 30,
      },
      {
        state: await this.loginSubnet24Limiter.get(subnetKey),
        max: 60,
      },
    ];

    for (const c of checks) {
      if (c.state && c.state.remainingPoints <= 0 && c.state.msBeforeNext > 0) {
        this.throwTooManyRequests(res, c.state, c.max, c.msg);
      }
    }
  }

  /**
   * Records a failed login across all 4 composite keys and escalates progressive lockout (15m -> 1h -> 24h)
   */
  async recordLoginFailure(
    clientIp: string,
    emailNorm: string,
    res?: Response
  ): Promise<{ lockedOut: boolean; requiresChallenge: boolean }> {
    const ipEmailKey = `${clientIp}:${emailNorm}`;
    const subnetKey = this.getIpv4Subnet24(clientIp);

    let lockedOut = false;
    let consumed = 1;

    try {
      const r1 = await this.loginIpEmailLimiter.consume(ipEmailKey, 1);
      consumed = r1.consumedPoints;
      if (res) this.applyRateLimitHeaders(res, r1, 5);
    } catch (rlErr: any) {
      lockedOut = true;
      await this.escalatePenaltyBox(ipEmailKey);
      this.throwTooManyRequests(
        res,
        rlErr,
        5,
        'Too many failed sign-in attempts. Access from this IP is locked temporarily.'
      );
    }

    await Promise.allSettled([
      this.loginEmailGlobalLimiter.consume(emailNorm, 1),
      this.loginIpSprayLimiter.consume(clientIp, 1),
      this.loginSubnet24Limiter.consume(subnetKey, 1),
    ]);

    return {
      lockedOut,
      requiresChallenge: consumed >= 2,
    };
  }

  async resetLoginFailures(clientIp: string, emailNorm: string): Promise<void> {
    const ipEmailKey = `${clientIp}:${emailNorm}`;
    await Promise.allSettled([
      this.loginIpEmailLimiter.delete(ipEmailKey),
      this.clearPenaltyBox(ipEmailKey),
    ]);
  }

  private async getActivePenaltySeconds(key: string): Promise<number> {
    if (this.redis && this.isRedisHealthy) {
      try {
        const ttl = await this.redis.ttl(`rl:penalty:lock:${key}`);
        return ttl > 0 ? ttl : 0;
      } catch {
        // Fallback to local
      }
    }
    const local = this.localPenaltyTiers.get(`lock:${key}`);
    if (local && local.expiresAt > Date.now()) {
      return Math.ceil((local.expiresAt - Date.now()) / 1000);
    }
    return 0;
  }

  private async escalatePenaltyBox(key: string): Promise<void> {
    const durationsSec = [15 * 60, 60 * 60, 24 * 60 * 60]; // 15m -> 1h -> 24h
    if (this.redis && this.isRedisHealthy) {
      try {
        const tier = await this.redis.incr(`rl:penalty:tier:${key}`);
        await this.redis.expire(`rl:penalty:tier:${key}`, 24 * 60 * 60);
        const lockSec = durationsSec[Math.min(tier - 1, durationsSec.length - 1)];
        await this.redis.set(`rl:penalty:lock:${key}`, String(tier), 'EX', lockSec);
        return;
      } catch {
        // Fallback below
      }
    }
    const prev = this.localPenaltyTiers.get(`tier:${key}`);
    const nextTier = prev && prev.expiresAt > Date.now() ? prev.tier + 1 : 1;
    this.localPenaltyTiers.set(`tier:${key}`, {
      tier: nextTier,
      expiresAt: Date.now() + 24 * 3600 * 1000,
    });
    const lockSec = durationsSec[Math.min(nextTier - 1, durationsSec.length - 1)];
    this.localPenaltyTiers.set(`lock:${key}`, {
      tier: nextTier,
      expiresAt: Date.now() + lockSec * 1000,
    });
  }

  private async clearPenaltyBox(key: string): Promise<void> {
    this.localPenaltyTiers.delete(`tier:${key}`);
    this.localPenaltyTiers.delete(`lock:${key}`);
    if (this.redis && this.isRedisHealthy) {
      await this.redis.del(`rl:penalty:tier:${key}`, `rl:penalty:lock:${key}`).catch(() => {});
    }
  }

  async consumeRegisterLimit(clientIp: string, res?: Response): Promise<void> {
    try {
      const r = await this.registerIpLimiter.consume(clientIp, 1);
      this.applyRateLimitHeaders(res, r, 5);
    } catch (err) {
      this.throwTooManyRequests(
        res,
        err,
        5,
        'Too many account registration attempts from this network. Please try again in 15 minutes.'
      );
    }
  }

  async consumeForgotPasswordLimit(clientIp: string, emailNorm: string, res?: Response): Promise<void> {
    try {
      const r = await this.forgotPassLimiter.consume(`${clientIp}:${emailNorm}`, 1);
      this.applyRateLimitHeaders(res, r, 3);
    } catch (err) {
      this.throwTooManyRequests(
        res,
        err,
        3,
        'Too many password reset requests. Please check your inbox or wait 15 minutes.'
      );
    }
  }

  async consumeTotpLimit(userId: string, res?: Response): Promise<void> {
    try {
      const r = await this.totpVerifyLimiter.consume(userId, 1);
      this.applyRateLimitHeaders(res, r, 5);
    } catch (err) {
      this.throwTooManyRequests(
        res,
        err,
        5,
        'Too many verification code attempts. Please wait 15 minutes before trying again.'
      );
    }
  }

  async consumePublicEndpointLimit(clientIp: string, res?: Response): Promise<void> {
    try {
      const r = await this.publicEndpointLimiter.consume(clientIp, 1);
      this.applyRateLimitHeaders(res, r, 120);
    } catch (err) {
      this.throwTooManyRequests(res, err, 120);
    }
  }

  async consumeAuthenticatedApiPoints(
    actorKey: string,
    cost = 1,
    res?: Response
  ): Promise<void> {
    try {
      const r = await this.apiWeightedBucket.consume(actorKey, cost);
      this.applyRateLimitHeaders(res, r, 600);
    } catch (err) {
      this.throwTooManyRequests(res, err, 600);
    }
  }

  /**
   * Per-API-Key dynamic rate limit (`rateLimitPerMin` configured per key)
   */
  async consumeApiKeyQuota(
    apiKeyId: string,
    limitPerMin: number,
    res?: Response
  ): Promise<void> {
    const cap = Math.max(10, Math.min(5000, Number(limitPerMin) || 120));
    const bucketKey = `rl:apikey:${apiKeyId}:${Math.floor(Date.now() / 60_000)}`;

    if (this.redis && this.isRedisHealthy) {
      try {
        const count = await this.redis.incr(bucketKey);
        if (count === 1) {
          await this.redis.expire(bucketKey, 65);
        }
        const remaining = Math.max(0, cap - count);
        const msBeforeNext = 60_000 - (Date.now() % 60_000);
        if (count > cap) {
          this.throwTooManyRequests(
            res,
            { msBeforeNext, remainingPoints: 0 } as RateLimiterRes,
            cap,
            `API key rate limit (${cap} req/min) exceeded.`
          );
        }
        this.applyRateLimitHeaders(
          res,
          { msBeforeNext, remainingPoints: remaining } as RateLimiterRes,
          cap
        );
        return;
      } catch (err) {
        if (err instanceof HttpException) throw err;
      }
    }

    // Memory fallback
    const currentCount = (this.localNonceStore.get(bucketKey) || 0) + 1;
    this.localNonceStore.set(bucketKey, currentCount);
    if (currentCount > cap) {
      this.throwTooManyRequests(
        res,
        { msBeforeNext: 30_000, remainingPoints: 0 } as RateLimiterRes,
        cap,
        `API key rate limit (${cap} req/min) exceeded.`
      );
    }
  }

  /**
   * Atomically marks a token/nonce/TOTP timeStep as consumed (returns `true` ONLY on first use; `false` on replay!).
   */
  async markSingleUseToken(namespace: string, tokenKey: string, ttlSeconds = 120): Promise<boolean> {
    const fullKey = `once:${namespace}:${tokenKey}`;
    if (this.redis && this.isRedisHealthy) {
      try {
        const res = await this.redis.set(fullKey, '1', 'EX', ttlSeconds, 'NX');
        return res === 'OK';
      } catch {
        // Fallback to local map if Redis temporarily drops
      }
    }

    const now = Date.now();
    const existingExp = this.localNonceStore.get(fullKey);
    if (existingExp && existingExp > now) {
      return false;
    }
    this.localNonceStore.set(fullKey, now + ttlSeconds * 1000);
    return true;
  }

  /**
   * Short-TTL Redis JSON cache helpers for high-frequency read paths (system settings, plans, analytics).
   * Gracefully degrades to cache-miss if Redis is unavailable so availability is never impacted.
   */
  async getCachedJson<T>(cacheKey: string): Promise<T | null> {
    if (!this.redis || !this.isRedisHealthy) return null;
    try {
      const raw = await this.redis.get(cacheKey);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setCachedJson(cacheKey: string, value: unknown, ttlSeconds = 30): Promise<void> {
    if (!this.redis || !this.isRedisHealthy) return;
    try {
      await this.redis.set(cacheKey, JSON.stringify(value), 'EX', Math.max(1, Math.floor(ttlSeconds)));
    } catch {
      // Best-effort cache write
    }
  }

  async deleteCacheKeys(...keys: string[]): Promise<void> {
    if (!this.redis || !this.isRedisHealthy || keys.length === 0) return;
    try {
      await this.redis.del(...keys);
    } catch {
      // Best-effort invalidation
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    if (this.redis) {
      await this.redis.quit().catch(() => {});
    }
  }
}
