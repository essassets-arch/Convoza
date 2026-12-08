import 'reflect-metadata';
import * as bcrypt from 'bcryptjs';
import * as dns from 'dns';
import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  encryptSecret,
  decryptSecret,
  assertSafeExternalUrlResolved,
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  generateRecoveryCodes,
  solvePowChallenge,
} from '../../packages/configuration/src';
import { ApiKeyScope, SecurityAuditAction } from '../../packages/shared-types/src';
import { RedisSecurityService } from '../../apps/api/src/common/security/redis-security.service';
import { BotShieldService } from '../../apps/api/src/common/security/bot-shield.service';
import { CsrfGuard } from '../../apps/api/src/common/guards/csrf.guard';
import { JwtAuthGuard } from '../../apps/api/src/common/guards/jwt-auth.guard';
import {
  CSRF_COOKIE_NAME,
  WORKSPACE_ACCESS_COOKIE,
  ADMIN_ACCESS_COOKIE,
  generateSignedCsrfToken,
  setAuthCookies,
} from '../../apps/api/src/common/security/cookie-auth.util';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service';
import { RegisterDto, UpdateProfileDto } from '../../apps/api/src/modules/auth/dto/auth.dto';
import { WebhooksService } from '../../apps/api/src/modules/webhooks/webhooks.service';
import { Wave3GrowthService } from '../../apps/api/src/modules/wave3-growth/wave3-growth.service';
import { translateMetaError } from '../../apps/api/src/common/security/meta-error-translator';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service';
import { TalkNexBridgeService } from '../../apps/api/src/modules/talknex-bridge/talknex-bridge.service';

describe('ESS Level-5 Security Fortress — 12-Vector Red-Team Suite', () => {
  let redisSecurity: RedisSecurityService;

  beforeAll(() => {
    delete process.env.REDIS_URL; // Uses deterministic Fail-Closed insurance limiters for unit tests
    process.env.ENFORCE_BOT_SHIELD_IN_TESTS = 'true';
    process.env.JWT_SECRET = 'redteam-unit-jwt-secret-key-2026-convoza';
    process.env.REFRESH_TOKEN_SECRET = 'redteam-unit-refresh-secret-key-2026-convoza';
    process.env.CREDENTIALS_ENCRYPTION_KEY = 'convoza-redteam-current-master-key-32bytes';
    redisSecurity = new RedisSecurityService();
  });

  afterAll(async () => {
    delete process.env.ENFORCE_BOT_SHIELD_IN_TESTS;
    await redisSecurity.onModuleDestroy();
  });

  // VECTOR 1: X-Forwarded-For Spoofing Immunity & Composite Rate Limit 429 + Retry-After
  it('Vector 1: ignores spoofed X-Forwarded-For headers and enforces 429 + Retry-After on login brute-force', async () => {
    const spoofedReq: any = {
      ip: '::ffff:198.51.100.44',
      headers: {
        'x-forwarded-for': '1.1.1.1, 8.8.8.8',
        'cf-connecting-ip': '9.9.9.9',
      },
      socket: { remoteAddress: '198.51.100.44' },
    };

    // Must extract Express-verified req.ip, never raw spoofed headers
    expect(redisSecurity.getTrustedClientIp(spoofedReq)).toBe('198.51.100.44');

    const headersSet: Record<string, string> = {};
    const mockRes: any = {
      setHeader: (k: string, v: any) => {
        headersSet[k] = String(v);
      },
    };

    const victimEmail = `victim-${Date.now()}@emperorsmartsolutions.com`;
    // Fail-closed memory insurance limiter allows 4 failures, 5th throws 429 with Retry-After header
    for (let i = 0; i < 4; i++) {
      await redisSecurity.recordLoginFailure('198.51.100.44', victimEmail, mockRes);
    }

    let caughtErr: any = null;
    try {
      await redisSecurity.recordLoginFailure('198.51.100.44', victimEmail, mockRes);
    } catch (err) {
      caughtErr = err;
    }

    expect(caughtErr).toBeTruthy();
    expect(caughtErr.getStatus()).toBe(429);
    expect(Number(headersSet['Retry-After'])).toBeGreaterThan(0);
  });

  // VECTOR 2: Global Distributed Botnet Spray Against One Email Triggers Adaptive Bot Challenge
  it('Vector 2: triggers adaptive bot challenge after 3 failed logins against an email across rotated IPs', async () => {
    const targetEmail = `founder-${Date.now()}@emperorsmartsolutions.com`;
    expect(await redisSecurity.shouldRequireLoginChallenge('203.0.113.1', targetEmail)).toBe(false);

    await redisSecurity.recordLoginFailure('203.0.113.1', targetEmail);
    await redisSecurity.recordLoginFailure('203.0.113.2', targetEmail);
    await redisSecurity.recordLoginFailure('203.0.113.3', targetEmail);

    // Even from a brand-new 4th IP, adaptive bot challenge is now mandatory for this email
    expect(await redisSecurity.shouldRequireLoginChallenge('203.0.113.4', targetEmail)).toBe(true);
  });

  // VECTOR 3: Argon2id Hashing, Legacy Bcrypt Auto-Upgrade & Anti-Enumeration
  it('Vector 3: hashes passwords with Argon2id, transparently upgrades legacy bcrypt on login, and prevents enumeration', async () => {
    const legacyBcryptHash = await bcrypt.hash('LegacyPass@2026!', 10);
    expect(legacyBcryptHash.startsWith('$2')).toBe(true);

    let updatedUserData: any = null;
    const mockUser = {
      id: 'usr_legacy_1',
      email: 'legacy@emperorsmartsolutions.com',
      name: 'Legacy Owner',
      passwordHash: legacyBcryptHash,
      isActive: true,
      twoFactorEnabled: false,
      lockedUntil: null,
      failedLoginCount: 0,
      memberships: [
        {
          organizationId: 'org_1',
          role: 'ORG_OWNER',
          organization: { id: 'org_1', name: 'ESS', slug: 'ess', isSuspended: false },
        },
      ],
    };

    const mockPrisma: any = {
      user: {
        findUnique: jest.fn().mockImplementation(({ where }) =>
          where.email === mockUser.email ? Promise.resolve(mockUser) : Promise.resolve(null)
        ),
        update: jest.fn().mockImplementation(({ data }) => {
          updatedUserData = data;
          return Promise.resolve({ ...mockUser, ...data });
        }),
      },
      session: {
        create: jest
          .fn()
          .mockResolvedValue({ id: 'sess_1', familyId: 'fam_1', deviceLabel: 'Chrome on Windows' }),
      },
    };
    const mockJwt = new JwtService({ secret: process.env.JWT_SECRET });
    const mockAudit: any = { record: jest.fn().mockResolvedValue(undefined) };

    const authService = new AuthService(mockPrisma, mockJwt, redisSecurity, mockAudit);

    // 1. Unknown email vs wrong password return identical generic message
    await expect(
      authService.login(
        { email: 'nobody@emperorsmartsolutions.com', password: 'WrongPassword1!' },
        '198.51.100.77'
      )
    ).rejects.toThrow('Invalid email or password');

    await expect(
      authService.login({ email: mockUser.email, password: 'WrongPassword1!' }, '198.51.100.78')
    ).rejects.toThrow('Invalid email or password');

    // 2. Valid login on legacy bcrypt transparently upgrades hash to $argon2id$
    const loginRes: any = await authService.login(
      { email: mockUser.email, password: 'LegacyPass@2026!' },
      '198.51.100.79',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0'
    );
    expect(loginRes.mfaRequired).toBe(false);
    expect(updatedUserData?.passwordHash).toBeDefined();
    expect(String(updatedUserData.passwordHash).startsWith('$argon2id$')).toBe(true);
  });

  // VECTOR 4: HttpOnly / SameSite Cookie Isolation & Refresh Token Family Reuse Theft Detection
  it('Vector 4: sets HttpOnly SameSite cookies and revokes entire session family on stolen refresh token replay', async () => {
    const cookiesWritten: Array<{ name: string; val: string; opts: any }> = [];
    const mockRes: any = {
      cookie: (name: string, val: string, opts: any) => cookiesWritten.push({ name, val, opts }),
    };

    setAuthCookies(mockRes, 'workspace', 'acc_tok', 'ref_tok');
    setAuthCookies(mockRes, 'admin', 'adm_acc', 'adm_ref');

    const wsCookie = cookiesWritten.find((c) => c.name === WORKSPACE_ACCESS_COOKIE)!;
    const admCookie = cookiesWritten.find((c) => c.name === ADMIN_ACCESS_COOKIE)!;
    expect(wsCookie.opts.httpOnly).toBe(true);
    expect(wsCookie.opts.sameSite).toBe('lax');
    expect(admCookie.opts.httpOnly).toBe(true);
    expect(admCookie.opts.sameSite).toBe('strict');

    // Simulate attacker replaying an already-rotated previousTokenHash
    let revokedFamilyWhere: any = null;
    const mockPrisma: any = {
      session: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue({
          id: 'sess_compromised',
          userId: 'usr_1',
          familyId: 'family_chain_99',
        }),
        updateMany: jest.fn().mockImplementation(({ where }) => {
          revokedFamilyWhere = where;
          return Promise.resolve({ count: 3 });
        }),
      },
    };
    const mockAudit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const authService = new AuthService(
      mockPrisma,
      new JwtService({ secret: process.env.JWT_SECRET }),
      redisSecurity,
      mockAudit
    );

    await expect(authService.refreshToken('already_used_refresh_token_hex')).rejects.toThrow(
      /Compromised session token replay detected/i
    );
    expect(revokedFamilyWhere).toEqual({ familyId: 'family_chain_99' });
    expect(mockAudit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: SecurityAuditAction.REFRESH_REUSE_DETECTED })
    );
  });

  // VECTOR 5: Signed Double-Submit CsrfGuard Enforcement
  it('Vector 5: blocks state-changing cookie requests without valid signed X-CSRF-Token while allowing x-api-key', () => {
    const csrfGuard = new CsrfGuard();

    const makeCtx = (reqOverrides: any): ExecutionContext =>
      ({
        getType: () => 'http',
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            originalUrl: '/api/v1/campaigns',
            headers: { origin: 'http://localhost:3001' },
            cookies: {},
            ...reqOverrides,
          }),
        }),
      }) as any;

    // 1. Cookie-authenticated POST without X-CSRF-Token -> Blocked (403)
    expect(() =>
      csrfGuard.canActivate(
        makeCtx({
          cookies: { [WORKSPACE_ACCESS_COOKIE]: 'jwt_cookie_val' },
        })
      )
    ).toThrow(ForbiddenException);

    // 2. Cookie-authenticated POST with forged unsigned X-CSRF-Token -> Blocked (403)
    expect(() =>
      csrfGuard.canActivate(
        makeCtx({
          cookies: {
            [WORKSPACE_ACCESS_COOKIE]: 'jwt_cookie_val',
            [CSRF_COOKIE_NAME]: 'forged.token',
          },
          headers: { origin: 'http://localhost:3001', 'x-csrf-token': 'forged.token' },
        })
      )
    ).toThrow(ForbiddenException);

    // 3. Valid signed CSRF cookie + matching X-CSRF-Token header -> Allowed
    const validCsrf = generateSignedCsrfToken();
    expect(
      csrfGuard.canActivate(
        makeCtx({
          cookies: {
            [WORKSPACE_ACCESS_COOKIE]: 'jwt_cookie_val',
            [CSRF_COOKIE_NAME]: validCsrf,
          },
          headers: { origin: 'http://localhost:3001', 'x-csrf-token': validCsrf },
        })
      )
    ).toBe(true);

    // 4. Server-to-server x-api-key request -> Allowed without browser CSRF cookie
    expect(
      csrfGuard.canActivate(
        makeCtx({
          headers: { 'x-api-key': 'cvz_live_12345678_secret' },
        })
      )
    ).toBe(true);
  });

  // VECTOR 6: RFC 6238 TOTP 2FA, 30s Replay Lock & Single-Use Backup Recovery Codes
  it('Vector 6: verifies 6-digit TOTP codes, blocks 30-second TOTP replay, and consumes backup recovery codes once', async () => {
    const secret = generateTotpSecret(20);
    const encryptedSecret = encryptSecret(secret);
    const liveCode = generateTotpCode(secret);
    expect(verifyTotpCode(secret, liveCode).valid).toBe(true);

    const { plainCodes, hashedCodes } = generateRecoveryCodes(8);
    expect(plainCodes).toHaveLength(8);

    const dbUser: any = {
      id: `usr_2fa_${Date.now()}`,
      email: 'secure2fa@emperorsmartsolutions.com',
      name: '2FA Owner',
      isActive: true,
      twoFactorEnabled: true,
      twoFactorSecret: encryptedSecret,
      twoFactorRecoveryHashes: [...hashedCodes],
      memberships: [],
    };

    const jwtSvc = new JwtService({ secret: process.env.JWT_SECRET });
    const challengeToken = jwtSvc.sign(
      { sub: dbUser.id, email: dbUser.email, purpose: 'mfa_login' },
      { secret: process.env.JWT_SECRET, expiresIn: '5m' }
    );

    const mockPrisma: any = {
      user: {
        findUnique: jest.fn().mockImplementation(() => Promise.resolve(dbUser)),
        update: jest.fn().mockImplementation(({ data }) => {
          Object.assign(dbUser, data);
          return Promise.resolve(dbUser);
        }),
      },
      session: {
        create: jest
          .fn()
          .mockResolvedValue({ id: 'sess_2fa', familyId: 'fam_2fa', deviceLabel: 'Chrome' }),
      },
    };
    const mockAudit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const authService = new AuthService(mockPrisma, jwtSvc, redisSecurity, mockAudit);

    // First use of 6-digit TOTP succeeds
    const firstVerify = await authService.verifyTwoFactorLogin(
      { mfaChallengeToken: challengeToken, code: liveCode },
      '198.51.100.90'
    );
    expect(firstVerify.tokens.accessToken).toBeDefined();

    // Immediate replay of the SAME 6-digit TOTP within the 30s window is blocked!
    await expect(
      authService.verifyTwoFactorLogin(
        { mfaChallengeToken: challengeToken, code: liveCode },
        '198.51.100.90'
      )
    ).rejects.toThrow(/just used|Invalid/i);

    // Single-use recovery code works once, then is burned permanently
    const recoveryCode = plainCodes[0];
    const recoveryLogin = await authService.verifyTwoFactorLogin(
      { mfaChallengeToken: challengeToken, code: recoveryCode },
      '198.51.100.90'
    );
    expect(recoveryLogin.tokens.accessToken).toBeDefined();
    expect(dbUser.twoFactorRecoveryHashes).toHaveLength(7);

    await expect(
      authService.verifyTwoFactorLogin(
        { mfaChallengeToken: challengeToken, code: recoveryCode },
        '198.51.100.90'
      )
    ).rejects.toThrow(UnauthorizedException);
  });

  // VECTOR 7: Scoped & CIDR IP-Allowlisted cvz_live_... API Key Enforcement
  it('Vector 7: blocks API keys outside CIDR allowlist or lacking required endpoint scope', async () => {
    const rawKey = 'cvz_live_abcd1234_supersecretkeypayload';
    const mockKeyRecord = {
      id: 'key_1',
      name: 'ERP Sender Only',
      keyPrefix: 'cvz_live_abcd1234',
      organizationId: 'org_1',
      isActive: true,
      expiresAt: null,
      allowedIps: ['203.0.113.0/24'],
      rateLimitPerMin: 60,
      scopes: [ApiKeyScope.MESSAGES_SEND],
      organization: { id: 'org_1', name: 'ESS', slug: 'ess', isSuspended: false },
    };

    const mockPrisma: any = {
      apiKey: {
        findFirst: jest.fn().mockResolvedValue(mockKeyRecord),
        update: jest.fn().mockResolvedValue(mockKeyRecord),
      },
    };
    const mockAudit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const guard = new JwtAuthGuard(mockPrisma, new Reflector(), redisSecurity, mockAudit);

    const buildApiCtx = (ip: string, method: string, url: string): ExecutionContext =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            ip,
            method,
            originalUrl: url,
            path: url,
            headers: { 'x-api-key': rawKey },
          }),
          getResponse: () => ({ setHeader: jest.fn() }),
        }),
      }) as any;

    // 1. Unauthorized IP outside 203.0.113.0/24 -> Blocked (403)
    await expect(
      guard.canActivate(buildApiCtx('198.51.100.25', 'POST', '/api/v1/messages/send'))
    ).rejects.toThrow(ForbiddenException);

    // 2. Allowed IP calling /api/v1/messages/send (within messages:send scope) -> Allowed
    expect(
      await guard.canActivate(buildApiCtx('203.0.113.42', 'POST', '/api/v1/messages/send'))
    ).toBe(true);

    // 3. Allowed IP trying to access /api/v1/campaigns (missing campaigns:write scope) -> Blocked (403)
    await expect(
      guard.canActivate(buildApiCtx('203.0.113.42', 'POST', '/api/v1/campaigns'))
    ).rejects.toThrow(ForbiddenException);

    // 4. Allowed IP trying to access /api/v1/admin/overview -> Blocked (403)
    await expect(
      guard.canActivate(buildApiCtx('203.0.113.42', 'GET', '/api/v1/admin/overview'))
    ).rejects.toThrow(ForbiddenException);
  });

  // VECTOR 8: DNS-Rebinding-Proof SSRF Guard
  it('Vector 8: blocks DNS-rebinding hostnames that resolve to loopback or cloud metadata IPs', async () => {
    const lookupSpy = jest
      .spyOn(dns.promises, 'lookup')
      .mockResolvedValueOnce([{ address: '169.254.169.254', family: 4 }] as any)
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }] as any)
      .mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }] as any);

    await expect(
      assertSafeExternalUrlResolved('https://rebind-aws-metadata.attacker.example/v1/chat')
    ).rejects.toThrow(/private or reserved|SSRF|internal/i);

    await expect(
      assertSafeExternalUrlResolved('https://rebind-loopback.attacker.example/webhook')
    ).rejects.toThrow(/private or reserved|SSRF|internal/i);

    const safe = await assertSafeExternalUrlResolved('https://api.openai.com/v1/chat/completions');
    expect(safe.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(safe.resolvedIps).toEqual(['93.184.216.34']);

    lookupSpy.mockRestore();
  });

  // VECTOR 9: Versioned v1: HKDF AES-256-GCM Rotation + Legacy 3-Part Token Compatibility
  it('Vector 9: supports zero-downtime AES-256-GCM key rotation and legacy 3-part token decryption', () => {
    const cryptoNode = require('crypto');
    const oldMasterKey = 'old-master-key-2025-convoza-vault';
    const newMasterKey = 'new-master-key-2026-convoza-vault';

    // 1. Create a legacy 3-part token (<iv>:<tag>:<ciphertext>) using Wave-1 scryptSync(oldMasterKey, 'salt', 32)
    const legacyDerived = cryptoNode.scryptSync(oldMasterKey, 'salt', 32);
    const iv = cryptoNode.randomBytes(12);
    const cipher = cryptoNode.createCipheriv('aes-256-gcm', legacyDerived, iv);
    let enc = cipher.update('EAAG_LIVE_META_WABA_TOKEN', 'utf8', 'hex');
    enc += cipher.final('hex');
    const legacy3Part = `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc}`;
    expect(legacy3Part.split(':')).toHaveLength(3);

    // 2. Create a v1 token under oldMasterKey
    process.env.CREDENTIALS_ENCRYPTION_KEY = oldMasterKey;
    delete process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS;
    const v1UnderOldKey = encryptSecret('whsec_razorpay_live_secret');
    expect(v1UnderOldKey.startsWith('v1:')).toBe(true);

    // 3. Rotate master key -> newMasterKey with CREDENTIALS_ENCRYPTION_KEY_PREVIOUS = oldMasterKey
    process.env.CREDENTIALS_ENCRYPTION_KEY = newMasterKey;
    process.env.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS = oldMasterKey;

    expect(decryptSecret(legacy3Part)).toBe('EAAG_LIVE_META_WABA_TOKEN');
    expect(decryptSecret(v1UnderOldKey)).toBe('whsec_razorpay_live_secret');

    const v1UnderNewKey = encryptSecret('fresh_secret_2026');
    expect(decryptSecret(v1UnderNewKey)).toBe('fresh_secret_2026');
  });

  // VECTOR 10: Mass-Assignment Injection Blocked by Strict ValidationPipe
  it('Vector 10: rejects unwhitelisted privilege-escalation fields (isSuperAdmin, role, walletBalance)', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    let regErr: any = null;
    try {
      await pipe.transform(
        {
          email: 'attacker@example.com',
          password: 'ValidPassword123!',
          name: 'Attacker',
          organizationName: 'Evil Org',
          isSuperAdmin: true,
        },
        { type: 'body', metatype: RegisterDto }
      );
    } catch (e) {
      regErr = e;
    }
    expect(regErr).toBeTruthy();
    expect(JSON.stringify(regErr.getResponse())).toMatch(/isSuperAdmin should not exist/i);

    let profErr: any = null;
    try {
      await pipe.transform(
        {
          name: 'Normal Name',
          role: 'ORG_OWNER',
        },
        { type: 'body', metatype: UpdateProfileDto }
      );
    } catch (e) {
      profErr = e;
    }
    expect(profErr).toBeTruthy();
    expect(JSON.stringify(profErr.getResponse())).toMatch(/role should not exist/i);
  });

  // VECTOR 11: Cloudflare Turnstile Hostname/Action Verification & Single-Use PoW Anti-Replay
  it('Vector 11: enforces Turnstile hostname/action match and blocks Proof-of-Work challenge replay', async () => {
    // Part A: Cryptographic PoW mode (when TURNSTILE_SECRET_KEY is unset)
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.TURNSTILE_SITE_KEY;
    const botShieldPow = new BotShieldService(redisSecurity);

    const issued = botShieldPow.issueChallenge('register', '203.0.113.55');
    expect(issued.mode).toBe('POW');
    const pow = issued.pow!;
    const nonce = solvePowChallenge(pow.prefix, pow.difficulty);

    await expect(
      botShieldPow.verifyHumanOrThrow({
        action: 'register',
        clientIp: '203.0.113.55',
        powSolution: {
          challengeId: pow.challengeId,
          difficulty: pow.difficulty,
          expiresAtMs: pow.expiresAtMs,
          signature: pow.signature,
          nonce,
        },
      })
    ).resolves.toBeUndefined();

    // Replaying the exact same solved PoW challenge a second time MUST fail!
    await expect(
      botShieldPow.verifyHumanOrThrow({
        action: 'register',
        clientIp: '203.0.113.55',
        powSolution: {
          challengeId: pow.challengeId,
          difficulty: pow.difficulty,
          expiresAtMs: pow.expiresAtMs,
          signature: pow.signature,
          nonce,
        },
      })
    ).rejects.toThrow(/already been redeemed/i);

    // Part B: Cloudflare Turnstile mode rejects mismatched hostname
    process.env.TURNSTILE_SITE_KEY = '0x4AAAAAA_test_sitekey';
    process.env.TURNSTILE_SECRET_KEY = '0x4AAAAAA_test_secret';
    process.env.TURNSTILE_ALLOWED_HOSTNAMES = 'convoza.emperorsmartsolutions.com';

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        hostname: 'phishing-clone.evil.example',
        action: 'login',
      }),
    } as any);

    const botShieldTurnstile = new BotShieldService(redisSecurity);
    await expect(
      botShieldTurnstile.verifyHumanOrThrow({
        action: 'login',
        clientIp: '203.0.113.88',
        turnstileToken: 'cf_turnstile_tok_1234567890123456',
      })
    ).rejects.toThrow(/blocked by security check/i);

    global.fetch = originalFetch;
    delete process.env.TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
  });

  // VECTOR 12: Wave-3 Drip Stop-on-Reply, Retargeting, BotFlow Variable Capture, Round-Robin & Integer-Paise Payment Links
  it('Vector 12: executes Drip stop-on-reply, READ_NOT_REPLIED retargeting, BotFlow customFields capture, Round-Robin routing, and integer-paise payment links', async () => {
    let stoppedEnrollmentUpdate: any = null;
    let createdRetargetCampaign: any = null;
    let updatedContactCustomFields: any = null;
    let assignedUserId: string | null = null;
    let createdPaymentLinkData: any = null;

    const mockPrisma: any = {
      dripEnrollment: {
        findMany: jest.fn().mockResolvedValue([{ id: 'enr_active_1' }]),
        updateMany: jest.fn().mockImplementation(({ data }) => {
          stoppedEnrollmentUpdate = data;
          return Promise.resolve({ count: 1 });
        }),
      },
      campaign: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'camp_parent_1',
          organizationId: 'org_1',
          phoneNumberId: '1410175982181803',
          variableMapping: { '1': '{{name}}' },
        }),
      },
      template: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'tpl_followup_1',
          name: 'followup_offer',
          status: 'APPROVED',
          components: [],
        }),
      },
      campaignRecipient: {
        findMany: jest.fn().mockResolvedValue([{ contactId: 'cnt_1' }, { contactId: 'cnt_2' }]),
      },
      chatbotFlowSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'bfs_1',
          chatbotFlowId: 'bf_1',
          currentNodeId: 'step_capture_city',
          capturedVars: {},
          status: 'ACTIVE',
          chatbotFlow: {
            id: 'bf_1',
            name: 'Lead Flow',
            isActive: true,
            nodes: [
              {
                id: 'step_capture_city',
                type: 'CAPTURE_ATTRIBUTE',
                captureFieldKey: 'city',
                nextNodeId: 'step_done',
              },
              {
                id: 'step_done',
                type: 'MESSAGE',
                body: 'Awesome, we serve {{city}}!',
              },
            ],
          },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      chatbotFlow: {
        update: jest.fn().mockResolvedValue({}),
      },
      contact: {
        update: jest.fn().mockImplementation(({ data }) => {
          updatedContactCustomFields = data.customFields;
          return Promise.resolve({});
        }),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          inboxAssignmentMode: 'ROUND_ROBIN',
          lastAssignedIdx: 0,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      membership: {
        findMany: jest.fn().mockResolvedValue([
          { userId: 'agent_a', role: 'AGENT' },
          { userId: 'agent_b', role: 'AGENT' },
        ]),
      },
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'conv_1',
          organizationId: 'org_1',
          phoneNumberId: '1410175982181803',
          contactId: 'cnt_1',
          assignedToUserId: null,
          organization: { id: 'org_1', name: 'Emperor Smart Solutions' },
          contact: { id: 'cnt_1', name: 'Aarav', phone: '+919876543210' },
        }),
        update: jest.fn().mockImplementation(({ data }) => {
          if (data.assignedToUserId) assignedUserId = data.assignedToUserId;
          return Promise.resolve({});
        }),
      },
      chatPaymentLink: {
        create: jest.fn().mockImplementation(({ data }) => {
          createdPaymentLinkData = data;
          return Promise.resolve({ id: 'pay_1', ...data });
        }),
      },
      $transaction: jest.fn().mockImplementation(async (arg: any) => {
        if (typeof arg === 'function') {
          const tx = {
            campaign: {
              create: jest.fn().mockImplementation(({ data }) => {
                createdRetargetCampaign = { id: 'camp_retarget_1', ...data };
                return Promise.resolve(createdRetargetCampaign);
              }),
            },
            campaignRecipient: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
            message: {
              create: jest.fn().mockResolvedValue({ id: 'msg_out_1', status: 'QUEUED' }),
            },
            conversation: { update: jest.fn().mockResolvedValue({}) },
            outboxEvent: { create: jest.fn().mockResolvedValue({}) },
            chatPaymentLink: {
              create: jest.fn().mockImplementation(({ data }) => {
                createdPaymentLinkData = data;
                return Promise.resolve({ id: 'pay_1', ...data });
              }),
            },
          };
          return arg(tx);
        }
        return Promise.all(arg);
      }),
    };

    const mockSpamShield: any = {
      assertCleanContent: jest.fn().mockResolvedValue(undefined),
      assertBroadcastRecipientAllowance: jest.fn().mockResolvedValue(undefined),
    };
    const mockGateway: any = { emitToOrg: jest.fn(), emitNewMessage: jest.fn() };

    const wave3 = new Wave3GrowthService(mockPrisma, mockSpamShield, mockGateway);

    // 12A. Drip stop-on-reply
    await wave3.stopActiveDripsOnCustomerReply('org_1', 'cnt_1');
    expect(stoppedEnrollmentUpdate?.status).toBe('STOPPED_ON_REPLY');

    // 12B. Smart Broadcast Retargeting (READ_NOT_REPLIED)
    const retarget = await wave3.createRetargetCampaign('org_1', {
      parentCampaignId: 'camp_parent_1',
      name: 'Diwali Warm Retarget',
      retargetFilter: 'READ_NOT_REPLIED',
      templateId: 'tpl_followup_1',
    });
    expect(retarget.totalRecipients).toBe(2);
    expect(createdRetargetCampaign.retargetFilter).toBe('READ_NOT_REPLIED');

    // 12C. BotFlow variable capture into contact.customFields
    const handled = await wave3.handleInboundBotFlow({
      organizationId: 'org_1',
      conversationId: 'conv_1',
      contact: { id: 'cnt_1', phone: '+919876543210', name: 'Aarav', customFields: { plan: 'Pro' } },
      phoneNumberId: '1410175982181803',
      inboundText: 'Ahmedabad',
    });
    expect(handled).toBe(true);
    expect(updatedContactCustomFields).toEqual({ plan: 'Pro', city: 'Ahmedabad' });

    // 12D. Round-Robin agent assignment (advances from index 0 -> index 1 = agent_b)
    const chosen = await wave3.autoAssignConversation('org_1', 'conv_1');
    expect(chosen).toBe('agent_b');
    expect(assignedUserId).toBe('agent_b');

    // 12E. In-Chat Payment Link integer Paise precision (₹1,499.50 -> 149950 paise, zero float error)
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    await wave3.createAndSendChatPaymentLink('org_1', {
      conversationId: 'conv_1',
      amountInr: 1499.5,
      description: 'Annual Growth Subscription',
    });
    expect(createdPaymentLinkData.amountPaise).toBe(149950);
    expect(Number.isInteger(createdPaymentLinkData.amountPaise)).toBe(true);
  });

  // VECTOR 13: Regression Guard — Authenticated Dashboard Burst Never False-429s While Public Flood Still Blocks
  it('Vector 13: permits realistic authenticated dashboard burst (60 GETs) without 429 while still capping unauthenticated public flood', async () => {
    const actorId = `usr_burst_${Date.now()}`;
    const headers: Record<string, string> = {};
    const mockRes: any = {
      setHeader: (k: string, v: any) => {
        headers[k] = String(v);
      },
    };

    // 60 rapid authenticated GET requests must all pass cleanly under the 600-pt per-user bucket
    for (let i = 0; i < 60; i++) {
      await expect(
        redisSecurity.consumeAuthenticatedApiPoints(actorId, 1, mockRes)
      ).resolves.toBeUndefined();
    }
    expect(headers['X-RateLimit-Limit']).toBe('600');
    expect(Number(headers['X-RateLimit-Remaining'])).toBeGreaterThanOrEqual(500);

    // Anonymous public IP flood beyond 120 req/min must still be rejected with 429
    const floodIp = `198.51.100.${(Date.now() % 200) + 10}`;
    for (let i = 0; i < 120; i++) {
      await redisSecurity.consumePublicEndpointLimit(floodIp, mockRes);
    }
    let floodErr: any = null;
    try {
      await redisSecurity.consumePublicEndpointLimit(floodIp, mockRes);
    } catch (err) {
      floodErr = err;
    }
    expect(floodErr).toBeTruthy();
    expect(floodErr.getStatus()).toBe(429);
  });

  // VECTOR 14: Universal Meta Error Translator (Plain-English Next Steps)
  it('Vector 14: translates Meta error codes 131047, 130000, 3441067, and 3441106 into actionable user guidance', () => {
    const winClosed = translateMetaError(131047, 'Re-engagement message');
    expect(winClosed.actionType).toBe('SEND_TEMPLATE');
    expect(winClosed.title).toMatch(/24-Hour/i);

    const callingOff = translateMetaError(130000, 'Calling API not enabled');
    expect(callingOff.actionType).toBe('ENABLE_CALLING');

    const portfolioLock = translateMetaError(3441067, 'portfolio you do not manage');
    expect(portfolioLock.actionType).toBe('RECONNECT_NUMBER');

    const autoLists = translateMetaError(3441106, 'turn off auto lists');
    expect(autoLists.title).toMatch(/Auto Lists/i);
  });

  // VECTOR 15: Programmatic Calling Readiness Guardrails (24h Closed & Meta 1/day + 2/week Consent Caps)
  it('Vector 15: blocks call permission request programmatically when 24h window is closed or Meta 1/day cap is reached', async () => {
    const buildCallsService = (opts: { windowOpen: boolean; req24h: number; req7d: number; talknexEnabled?: boolean }) => {
      const mockPrisma: any = {
        conversation: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'conv_1',
            organizationId: 'org_1',
            phoneNumberId: '1410175982181803',
            contactId: 'cnt_1',
            customerWindowExpiresAt: opts.windowOpen
              ? new Date(Date.now() + 60 * 60 * 1000)
              : new Date(Date.now() - 60 * 60 * 1000),
            callPermissionStatus: 'NONE',
            callPermissionExpiresAt: null,
            contact: { id: 'cnt_1', phone: '+919876543210' },
            phoneNumber: {
              id: 'pn_1',
              callingEnabled: true,
              messagingLimitTier: 'TIER_1K',
            },
          }),
        },
        message: {
          count: jest
            .fn()
            .mockResolvedValueOnce(opts.req24h)
            .mockResolvedValueOnce(opts.req7d),
        },
        talkNexBridgeConfig: {
          findUnique: jest.fn().mockResolvedValue(
            opts.talknexEnabled
              ? {
                  enabled: true,
                  talknexOrgId: 'tnx_1',
                  defaultAgentName: 'Riya',
                  hasLiveSipTrunk: Boolean((opts as any).hasLiveSipTrunk),
                }
              : null
          ),
        },
      };
      const mockGateway: any = { broadcastNewMessage: jest.fn(), broadcastConversationUpdate: jest.fn() };
      return new CallsService(mockPrisma, mockGateway);
    };

    // Case A: 24h Closed without live carrier SIP trunk -> blocks Meta perm & hides placeholder PSTN phone calls
    const closedSvc = buildCallsService({ windowOpen: false, req24h: 0, req7d: 0, talknexEnabled: true });
    const readinessClosed = await closedSvc.getCallingReadiness('org_1', 'conv_1');
    expect(readinessClosed.canRequestPermission).toBe(false);
    expect(readinessClosed.blockReasonCode).toBe('WINDOW_CLOSED');
    expect(readinessClosed.talknexReady).toBe(true);
    expect(readinessClosed.canTriggerTalkNexPhoneCall).toBe(false);
    expect(readinessClosed.canTriggerTalkNexWhatsAppCall).toBe(false);

    // Case B: 24h Open but already requested 1x in last 24h -> DAILY_LIMIT_REACHED
    const cappedSvc = buildCallsService({ windowOpen: true, req24h: 1, req7d: 1 });
    const readinessCapped = await cappedSvc.getCallingReadiness('org_1', 'conv_1');
    expect(readinessCapped.canRequestPermission).toBe(false);
    expect(readinessCapped.blockReasonCode).toBe('DAILY_LIMIT_REACHED');

    // Case C: 7-day Call Permission GRANTED + TalkNex connected -> Native WhatsApp AI Calling UNLOCKED!
    const grantedPrisma: any = {
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'conv_granted',
          contactId: 'c_1',
          phoneNumberId: '1410175982181803',
          customerWindowExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          callPermissionStatus: 'GRANTED',
          callPermissionExpiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          contact: { id: 'c_1', phone: '+916354351080' },
          phoneNumber: { id: 'pn_1', callingEnabled: true, messagingLimitTier: 'TIER_1K', inboundCallMode: 'AI_INSTANT' },
        }),
      },
      message: { count: jest.fn().mockResolvedValue(0) },
      talkNexBridgeConfig: {
        findUnique: jest.fn().mockResolvedValue({
          enabled: true,
          talknexOrgId: 'tnx_1',
          defaultAgentName: 'Riya',
          hasLiveSipTrunk: false,
        }),
      },
    };
    const grantedSvc = new CallsService(grantedPrisma, { broadcastNewMessage: jest.fn() } as any);
    const readinessGranted = await grantedSvc.getCallingReadiness('org_1', 'conv_granted');
    expect(readinessGranted.callPermissionGranted).toBe(true);
    expect(readinessGranted.canTriggerTalkNexWhatsAppCall).toBe(true);
    expect(readinessGranted.canTriggerTalkNexPhoneCall).toBe(false);
  });

  // VECTOR 16: TalkNex Bidirectional Bridge HMAC-SHA256 Signature, Timestamp Drift & Replay Defense
  it('Vector 16: verifies valid TalkNex HMAC signature and rejects tampered body, expired timestamp, and nonce replay', async () => {
    const rawSecret = 'ess_bridge_super_secret_key_2026_verified_123456';
    const encryptedSecret = encryptSecret(rawSecret);
    const mockPrisma: any = {
      talkNexBridgeConfig: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'cfg_1',
          organizationId: 'org_convoza_1',
          enabled: true,
          encryptedBridgeSecret: encryptedSecret,
        }),
      },
    };
    const mockGateway: any = { broadcastNewMessage: jest.fn(), broadcastConversationUpdate: jest.fn() };
    const bridge = new TalkNexBridgeService(mockPrisma, redisSecurity, mockGateway);

    const rawBody = JSON.stringify({ event: 'call.completed', callRecordId: 'call_99' });
    const ts = String(Date.now());
    const nonce = `nonce_${Date.now()}`;
    const validSig = bridge.computeBridgeSignature(ts, nonce, rawBody, rawSecret);

    // 1. Valid request succeeds
    const cfg = await bridge.verifyInboundBridgeRequest({
      targetOrgId: 'org_convoza_1',
      timestamp: ts,
      nonce,
      signature: validSig,
      rawBody,
    });
    expect(cfg.organizationId).toBe('org_convoza_1');

    // 2. Replaying the exact same nonce fails (401)
    await expect(
      bridge.verifyInboundBridgeRequest({
        targetOrgId: 'org_convoza_1',
        timestamp: ts,
        nonce,
        signature: validSig,
        rawBody,
      })
    ).rejects.toThrow(/Replayed/i);

    // 3. Tampered body with valid signature fails (401)
    await expect(
      bridge.verifyInboundBridgeRequest({
        targetOrgId: 'org_convoza_1',
        timestamp: ts,
        nonce: `${nonce}_tamper`,
        signature: bridge.computeBridgeSignature(ts, `${nonce}_tamper`, rawBody, rawSecret),
        rawBody: rawBody.replace('call_99', 'call_hacked'),
      })
    ).rejects.toThrow(/Invalid TalkNex bridge signature/i);

    // 4. Stale timestamp (>5 min drift) fails (401)
    const staleTs = String(Date.now() - 10 * 60 * 1000);
    await expect(
      bridge.verifyInboundBridgeRequest({
        targetOrgId: 'org_convoza_1',
        timestamp: staleTs,
        nonce: `${nonce}_stale`,
        signature: bridge.computeBridgeSignature(staleTs, `${nonce}_stale`, rawBody, rawSecret),
        rawBody,
      })
    ).rejects.toThrow(/expired/i);
  });

  // VECTOR 17: Native WhatsApp AI Calling Guardrails (7-Day Permission + Placeholder SIP Block)
  it('Vector 17: enforces 7-day WhatsApp Call Permission for TalkNex WhatsApp AI calls and blocks PSTN without a live SIP trunk', async () => {
    const rawSecret = 'ess_wa_ai_secret_2026_1234567890';
    const mockPrisma: any = {
      talkNexBridgeConfig: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'cfg_wa',
          organizationId: 'org_1',
          enabled: true,
          talknexBaseUrl: 'https://talknex.emperorsmartsolutions.com',
          talknexOrgId: 'tnx_1',
          encryptedBridgeSecret: encryptSecret(rawSecret),
          hasLiveSipTrunk: false,
        }),
      },
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'conv_ungranted',
          organizationId: 'org_1',
          phoneNumberId: '1410175982181803',
          contactId: 'c_1',
          callPermissionStatus: 'NONE',
          callPermissionExpiresAt: null,
          contact: { id: 'c_1', phone: '+916354351080', name: 'Karan' },
          phoneNumber: { phoneNumberId: '1410175982181803', whatsappAccount: { credentials: null } },
          messages: [],
        }),
      },
    };
    const bridge = new TalkNexBridgeService(mockPrisma, redisSecurity, {
      broadcastCallStatus: jest.fn(),
      broadcastConversationUpdate: jest.fn(),
    } as any);

    // 1. Native WHATSAPP AI call without 7-day customer Call Permission -> Blocked cleanly
    await expect(
      bridge.triggerAiCall('org_1', 'u_1', {
        conversationId: 'conv_ungranted',
        channel: 'WHATSAPP',
      })
    ).rejects.toThrow(/7-day customer Call Permission/i);

    // 2. PSTN_SIP call when hasLiveSipTrunk=false -> Blocked cleanly (no placeholder Tata SIP dialing)
    await expect(
      bridge.triggerAiCall('org_1', 'u_1', {
        conversationId: 'conv_ungranted',
        channel: 'PSTN_SIP',
      })
    ).rejects.toThrow(/live carrier SIP trunk/i);
  });

  // VECTOR 18: Meta `calls` Webhook Outbound Answer Relay & Inbound AI_INSTANT Auto-Answer
  it('Vector 18: routes outbound Meta sdp_type=answer to TalkNex and auto-answers inbound AI_INSTANT WhatsApp calls', async () => {
    const mockRelayAnswer = jest.fn().mockResolvedValue(true);
    const mockInboundAccept = jest.fn().mockResolvedValue({
      callRecordId: 'tnx_call_1',
      sessionId: 'wa_sess_in_1',
      sdpAnswer: 'v=0\r\no=- 0 0 IN IP4 95.111.242.173\r\ns=TalkNexAI\r\nt=0 0\r\n',
      agentName: 'Riya',
    });
    const mockRelayTerminate = jest.fn().mockResolvedValue(true);

    const mockTalkNexBridge: any = {
      relayOutboundWhatsAppAnswer: mockRelayAnswer,
      acceptInboundWhatsAppCallViaAi: mockInboundAccept,
      relayWhatsAppCallTerminate: mockRelayTerminate,
    };

    const mockGateway: any = {
      broadcastIncomingCall: jest.fn(),
      broadcastCallStatus: jest.fn(),
    };

    // Part A: Outbound call answered by customer -> must relay sdpAnswer to TalkNex, NOT ring inbox as inbound
    const mockPrismaOutbound: any = {
      phoneNumber: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pn_1',
          organizationId: 'org_1',
          phoneNumberId: '1410175982181803',
          inboundCallMode: 'AI_INSTANT',
          organization: { id: 'org_1', isSuspended: false },
          whatsappAccount: { credentials: null },
        }),
      },
      whatsAppCall: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'call_out_1',
          organizationId: 'org_1',
          phoneNumberId: '1410175982181803',
          metaCallId: 'wacid.out.123',
          direction: 'OUTBOUND',
          status: 'RINGING',
          talknexSessionId: 'wa_sess_out_1',
          answeredAt: null,
          sdpAnswer: null,
          contact: { id: 'c_1', phone: '+916354351080' },
        }),
        update: jest.fn().mockResolvedValue({
          id: 'call_out_1',
          metaCallId: 'wacid.out.123',
          status: 'IN_PROGRESS',
        }),
      },
    };

    const webhooksOut = new WebhooksService(
      mockPrismaOutbound,
      mockGateway,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      mockTalkNexBridge
    );

    await webhooksOut.processMetaWebhook({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'calls',
              value: {
                metadata: { phone_number_id: '1410175982181803' },
                calls: [
                  {
                    id: 'wacid.out.123',
                    direction: 'BUSINESS_INITIATED',
                    event: 'connect',
                    to: '916354351080',
                    session: { sdp_type: 'answer', sdp: 'v=0\r\ns=MetaAnswer\r\n' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(mockRelayAnswer).toHaveBeenCalledWith(
      'org_1',
      'wa_sess_out_1',
      'wacid.out.123',
      'v=0\r\ns=MetaAnswer\r\n'
    );
    expect(mockGateway.broadcastIncomingCall).not.toHaveBeenCalled();

    // Part B: Inbound customer WhatsApp call with inboundCallMode=AI_INSTANT -> Riya AI answers immediately
    const mockPrismaInbound: any = {
      phoneNumber: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pn_1',
          organizationId: 'org_1',
          phoneNumberId: '1410175982181803',
          inboundCallMode: 'AI_INSTANT',
          organization: { id: 'org_1', isSuspended: false },
          whatsappAccount: { credentials: null },
        }),
      },
      contact: {
        upsert: jest.fn().mockResolvedValue({ id: 'c_2', name: 'Karan', phone: '+916354351080' }),
      },
      conversation: {
        upsert: jest.fn().mockResolvedValue({ id: 'conv_2' }),
      },
      whatsAppCall: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: 'call_in_1', status: 'RINGING' }),
        upsert: jest.fn().mockResolvedValue({
          id: 'call_in_1',
          metaCallId: 'wacid.in.456',
          status: 'RINGING',
        }),
        update: jest.fn().mockResolvedValue({
          id: 'call_in_1',
          metaCallId: 'wacid.in.456',
          status: 'IN_PROGRESS',
        }),
      },
    };

    const webhooksIn = new WebhooksService(
      mockPrismaInbound,
      mockGateway,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      mockTalkNexBridge
    );

    await webhooksIn.processMetaWebhook({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'calls',
              value: {
                metadata: { phone_number_id: '1410175982181803' },
                calls: [
                  {
                    id: 'wacid.in.456',
                    direction: 'USER_INITIATED',
                    event: 'connect',
                    from: '916354351080',
                    session: { sdp_type: 'offer', sdp: 'v=0\r\ns=CustomerOffer\r\n' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(mockInboundAccept).toHaveBeenCalledTimes(1);
    expect(mockGateway.broadcastIncomingCall).not.toHaveBeenCalled();
  });
});
