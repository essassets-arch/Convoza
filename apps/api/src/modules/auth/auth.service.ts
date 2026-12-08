import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisSecurityService } from '../../common/security/redis-security.service';
import { SecurityAuditService } from '../../common/security/security-audit.service';
import {
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  UpdateProfileDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyTwoFactorLoginDto,
  EnableTwoFactorDto,
  DisableTwoFactorDto,
} from './dto/auth.dto';
import {
  UserRole,
  BillingPlanTier,
  SubscriptionStatus,
  SecurityAuditAction,
} from '@convoza/shared-types';
import {
  encryptSecret,
  decryptSecret,
  generateTotpSecret,
  buildTotpOtpAuthUri,
  verifyTotpCode,
  generateRecoveryCodes,
  hashOneTimeToken,
} from '@convoza/configuration';

const ARGON2_OPTIONS: argon2.HashOptions & { raw?: false } = {
  type: argon2.argon2id as 2,
  memoryCost: 19456, // 19 MiB (OWASP recommended)
  timeCost: 2,
  parallelism: 1,
  raw: false,
};

function parseDeviceLabel(userAgent?: string): string {
  const ua = String(userAgent || '');
  if (!ua) return 'Web Browser';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
      ? 'Chrome'
      : ua.includes('Firefox/')
        ? 'Firefox'
        : ua.includes('Safari/')
          ? 'Safari'
          : 'Browser';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS')
      ? 'macOS'
      : ua.includes('Android')
        ? 'Android'
        : ua.includes('iPhone') || ua.includes('iPad')
          ? 'iOS'
          : ua.includes('Linux')
            ? 'Linux'
            : 'Device';
  return `${browser} on ${os}`;
}

@Injectable()
export class AuthService {
  private dummyArgonHashPromise?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly redisSecurity: RedisSecurityService,
    private readonly securityAudit: SecurityAuditService
  ) {}

  private getJwtSecret(): string {
    if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: JWT_SECRET must be configured in production');
    }
    return 'dev-only-convoza-jwt-secret-not-for-prod';
  }

  private getDummyArgonHash(): Promise<string> {
    if (!this.dummyArgonHashPromise) {
      this.dummyArgonHashPromise = argon2.hash(
        'convoza-constant-time-anti-enumeration-dummy',
        ARGON2_OPTIONS
      );
    }
    return this.dummyArgonHashPromise;
  }

  async hashPassword(plain: string): Promise<string> {
    return argon2.hash(plain, ARGON2_OPTIONS);
  }

  async verifyPasswordWithUpgrade(
    plain: string,
    storedHash: string
  ): Promise<{ valid: boolean; needsRehash: boolean }> {
    if (!storedHash) return { valid: false, needsRehash: false };

    if (storedHash.startsWith('$argon2')) {
      try {
        const valid = await argon2.verify(storedHash, plain);
        return { valid, needsRehash: false };
      } catch {
        return { valid: false, needsRehash: false };
      }
    }

    // Legacy bcrypt support ($2a$, $2b$, $2y$) -> auto-upgrades to Argon2id upon login
    try {
      const valid = await bcrypt.compare(plain, storedHash);
      return { valid, needsRehash: valid };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }

  private hashRefreshToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private assertPasswordStrength(password: string): void {
    if (!password || password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long');
    }
    if (password.length > 128) {
      throw new BadRequestException('Password must not exceed 128 characters');
    }
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasNumber = /\d/.test(password);
    if (!hasLetter || !hasNumber) {
      throw new BadRequestException('Password must include at least one letter and one number');
    }
  }

  async register(dto: RegisterDto, ipAddress?: string, userAgent?: string) {
    this.assertPasswordStrength(dto.password);
    const emailNorm = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({
      where: { email: emailNorm },
    });

    if (existing) {
      throw new ConflictException('An account with this email address already exists');
    }

    const passwordHash = await this.hashPassword(dto.password);

    const baseSlug =
      dto.organizationName
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'org';
    const randomSuffix = crypto.randomBytes(3).toString('hex');
    const slug = `${baseSlug}-${randomSuffix}`;

    let starterPlan = await this.prisma.plan.findFirst({
      where: { tier: BillingPlanTier.STARTER },
    });

    if (!starterPlan) {
      starterPlan = await this.prisma.plan.create({
        data: {
          tier: BillingPlanTier.STARTER,
          name: 'Starter Plan',
          description: 'Essential official WhatsApp Cloud API automation for growing teams',
          priceMonthly: 1999,
          priceYearly: 19990,
          maxWhatsAppAccounts: 1,
          maxUsers: 3,
          contactAllowance: 2500,
          campaignMonthlyLimit: 5000,
          hasApiAccess: true,
          hasSharedInbox: true,
          hasAutomations: true,
          hasAdvancedAnalytics: false,
        },
      });
    }

    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: emailNorm,
          passwordHash,
          name: dto.name.trim(),
          phone: dto.phone,
          lastLoginAt: now,
          lastLoginIp: ipAddress,
        },
      });

      const organization = await tx.organization.create({
        data: {
          name: dto.organizationName.trim(),
          slug,
          supportEmail: emailNorm,
        },
      });

      const membership = await tx.membership.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          role: UserRole.ORG_OWNER,
        },
      });

      const currentPeriodEnd = new Date();
      currentPeriodEnd.setDate(currentPeriodEnd.getDate() + 14);

      await tx.subscription.create({
        data: {
          organizationId: organization.id,
          planId: starterPlan!.id,
          status: SubscriptionStatus.TRIALING,
          currentPeriodEnd,
        },
      });

      return { user, organization, membership };
    });

    const rawRefresh = crypto.randomBytes(48).toString('hex');
    const session = await this.storeSession(result.user.id, rawRefresh, ipAddress, userAgent);
    const tokens = await this.generateTokens(result.user.id, result.user.email, session.id, rawRefresh);

    await this.securityAudit.record({
      action: SecurityAuditAction.LOGIN_SUCCESS,
      resource: 'User',
      resourceId: result.user.id,
      userId: result.user.id,
      organizationId: result.organization.id,
      ipAddress,
      metadata: { event: 'REGISTER_AND_SIGN_IN', device: session.deviceLabel },
    });

    return {
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        phone: result.user.phone,
        isSuperAdmin: result.user.isSuperAdmin,
        twoFactorEnabled: false,
      },
      organization: result.organization,
      tokens,
    };
  }

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string, res?: any) {
    const emailNorm = dto.email.toLowerCase().trim();
    const clientIp = ipAddress || '127.0.0.1';

    // 1. Pre-check composite rate-limiter & progressive penalty box
    await this.redisSecurity.assertLoginNotBlocked(clientIp, emailNorm, res);

    const user = await this.prisma.user.findUnique({
      where: { email: emailNorm },
      include: {
        memberships: {
          where: { isActive: true },
          include: { organization: true },
        },
      },
    });

    // 2. Constant-time anti-enumeration password check
    if (!user || !user.isActive) {
      const dummyHash = await this.getDummyArgonHash();
      await argon2.verify(dummyHash, dto.password || '').catch(() => {});
      await this.redisSecurity.recordLoginFailure(clientIp, emailNorm, res);
      await this.securityAudit.record({
        action: SecurityAuditAction.LOGIN_FAILED,
        resource: 'Auth',
        ipAddress: clientIp,
        metadata: { emailHint: emailNorm.slice(0, 3) + '***', reason: 'ACCOUNT_NOT_FOUND_OR_DISABLED' },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const waitMin = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000));
      throw new UnauthorizedException(
        `Account temporarily locked for security. Please try again in ${waitMin} minute(s).`
      );
    }

    const { valid, needsRehash } = await this.verifyPasswordWithUpgrade(
      dto.password,
      user.passwordHash
    );

    if (!valid) {
      await this.prisma.user
        .update({
          where: { id: user.id },
          data: { failedLoginCount: { increment: 1 } },
        })
        .catch(() => {});

      await this.securityAudit.record({
        action: SecurityAuditAction.LOGIN_FAILED,
        resource: 'User',
        resourceId: user.id,
        userId: user.id,
        ipAddress: clientIp,
        metadata: { reason: 'BAD_PASSWORD' },
      });

      await this.redisSecurity.recordLoginFailure(clientIp, emailNorm, res);
      throw new UnauthorizedException('Invalid email or password');
    }

    // 3. Transparent Argon2id hash upgrade on valid login
    const upgradedHash = needsRehash ? await this.hashPassword(dto.password) : undefined;

    // 4. Enforce TOTP Two-Factor Verification if enabled on this user
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (dto.twoFactorCode) {
        await this.verifySecondFactorOrThrow(user, dto.twoFactorCode, clientIp, res);
      } else {
        if (upgradedHash) {
          await this.prisma.user.update({
            where: { id: user.id },
            data: { passwordHash: upgradedHash },
          });
        }
        const mfaChallengeToken = this.jwtService.sign(
          {
            sub: user.id,
            email: user.email,
            purpose: 'mfa_login',
          },
          {
            secret: this.getJwtSecret(),
            expiresIn: '5m',
          }
        );

        return {
          mfaRequired: true,
          mfaChallengeToken,
          user: {
            email: user.email,
            name: user.name,
          },
        };
      }
    }

    await this.redisSecurity.resetLoginFailures(clientIp, emailNorm);

    return this.finalizeAuthenticatedLogin(user, clientIp, userAgent, upgradedHash);
  }

  async verifyTwoFactorLogin(
    dto: VerifyTwoFactorLoginDto,
    ipAddress?: string,
    userAgent?: string,
    res?: any
  ) {
    const clientIp = ipAddress || '127.0.0.1';
    let decoded: any;
    try {
      decoded = this.jwtService.verify(dto.mfaChallengeToken, {
        secret: this.getJwtSecret(),
      });
    } catch {
      throw new UnauthorizedException('Verification session expired. Please sign in again.');
    }

    if (!decoded?.sub || decoded.purpose !== 'mfa_login') {
      throw new UnauthorizedException('Invalid verification challenge token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        memberships: {
          where: { isActive: true },
          include: { organization: true },
        },
      },
    });

    if (!user || !user.isActive || !user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new UnauthorizedException('Account verification state is invalid');
    }

    await this.verifySecondFactorOrThrow(user, dto.code, clientIp, res);
    await this.redisSecurity.resetLoginFailures(clientIp, user.email);

    return this.finalizeAuthenticatedLogin(user, clientIp, userAgent);
  }

  private async verifySecondFactorOrThrow(
    user: { id: string; twoFactorSecret: string | null; twoFactorRecoveryHashes?: string[] },
    rawCode: string,
    clientIp: string,
    res?: any
  ): Promise<void> {
    await this.redisSecurity.consumeTotpLimit(user.id, res);
    const cleaned = String(rawCode || '').trim();
    const secretBase32 = decryptSecret(user.twoFactorSecret || '');

    // Check 6-digit TOTP first
    if (/^\d{6}$/.test(cleaned.replace(/\s+/g, ''))) {
      const check = verifyTotpCode(secretBase32, cleaned);
      if (check.valid && check.matchedStep !== undefined) {
        const notReplayed = await this.redisSecurity.markSingleUseToken(
          'totp',
          `${user.id}:${check.matchedStep}`,
          95
        );
        if (!notReplayed) {
          throw new UnauthorizedException(
            'This authenticator code was just used. Wait a few seconds for the next 6-digit code.'
          );
        }
        return;
      }
    }

    // Check single-use backup recovery code (e.g. ABCD-EFGH)
    const candidateHash = hashOneTimeToken(cleaned);
    const existingHashes = Array.isArray(user.twoFactorRecoveryHashes)
      ? user.twoFactorRecoveryHashes
      : [];
    if (existingHashes.includes(candidateHash)) {
      const remaining = existingHashes.filter((h) => h !== candidateHash);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { twoFactorRecoveryHashes: remaining },
      });
      return;
    }

    await this.securityAudit.record({
      action: SecurityAuditAction.TWO_FACTOR_FAILED,
      resource: 'User',
      resourceId: user.id,
      userId: user.id,
      ipAddress: clientIp,
    });
    throw new UnauthorizedException('Invalid authenticator or backup recovery code');
  }

  private async finalizeAuthenticatedLogin(
    user: any,
    clientIp: string,
    userAgent?: string,
    upgradedPasswordHash?: string
  ) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: clientIp,
        failedLoginCount: 0,
        lockedUntil: null,
        ...(upgradedPasswordHash ? { passwordHash: upgradedPasswordHash } : {}),
      },
    });

    const rawRefresh = crypto.randomBytes(48).toString('hex');
    const session = await this.storeSession(user.id, rawRefresh, clientIp, userAgent);
    const tokens = await this.generateTokens(user.id, user.email, session.id, rawRefresh);

    await this.securityAudit.record({
      action: SecurityAuditAction.LOGIN_SUCCESS,
      resource: 'User',
      resourceId: user.id,
      userId: user.id,
      organizationId: user.memberships?.[0]?.organizationId || null,
      ipAddress: clientIp,
      metadata: {
        device: session.deviceLabel,
        mfaVerified: Boolean(user.twoFactorEnabled),
        argonUpgraded: Boolean(upgradedPasswordHash),
      },
    });

    return {
      mfaRequired: false,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        isSuperAdmin: user.isSuperAdmin,
        twoFactorEnabled: user.twoFactorEnabled,
      },
      organizations: (user.memberships || []).map((m: any) => ({
        id: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        role: m.role,
        isSuspended: m.organization.isSuspended,
      })),
      tokens,
    };
  }

  /**
   * Refresh Token Rotation WITH Family Reuse Theft Detection!
   */
  async refreshToken(rawRefreshInput: string, ipAddress?: string, userAgent?: string) {
    if (!rawRefreshInput) {
      throw new UnauthorizedException('Refresh session token is required');
    }

    const hashed = this.hashRefreshToken(rawRefreshInput);
    let session = await this.prisma.session.findUnique({
      where: { refreshToken: hashed },
      include: { user: true },
    });

    // Backwards-compatible fallback for pre-SHA256 sessions
    if (!session) {
      session = await this.prisma.session.findUnique({
        where: { refreshToken: rawRefreshInput },
        include: { user: true },
      });
    }

    // THEFT / REUSE DETECTION: Check if caller presented an already-rotated previousTokenHash!
    if (!session) {
      const reusedSession = await this.prisma.session.findFirst({
        where: { previousTokenHash: hashed },
        include: { user: true },
      });

      if (reusedSession) {
        await this.prisma.session.updateMany({
          where: { familyId: reusedSession.familyId },
          data: {
            revokedAt: new Date(),
            revokeReason: 'REFRESH_TOKEN_REUSE_DETECTED',
          },
        });

        await this.securityAudit.record({
          action: SecurityAuditAction.REFRESH_REUSE_DETECTED,
          resource: 'SessionFamily',
          resourceId: reusedSession.familyId,
          userId: reusedSession.userId,
          ipAddress,
          metadata: { sessionId: reusedSession.id },
        });

        throw new UnauthorizedException(
          'Compromised session token replay detected. All sessions in this chain have been signed out for your protection.'
        );
      }
    }

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired or signed out');
    }

    if (!session.user.isActive) {
      throw new UnauthorizedException('User account has been deactivated');
    }

    const newRawRefresh = crypto.randomBytes(48).toString('hex');
    const newHashedRefresh = this.hashRefreshToken(newRawRefresh);
    const tokens = await this.generateTokens(
      session.user.id,
      session.user.email,
      session.id,
      newRawRefresh
    );

    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.session.update({
      where: { id: session.id },
      data: {
        previousTokenHash: session.refreshToken,
        refreshToken: newHashedRefresh,
        expiresAt: newExpiresAt,
        lastActiveAt: new Date(),
        ipAddress: ipAddress || session.ipAddress,
        userAgent: userAgent || session.userAgent,
      },
    });

    return tokens;
  }

  async logout(rawRefreshToken: string, sessionId?: string) {
    if (rawRefreshToken) {
      const hashed = this.hashRefreshToken(rawRefreshToken);
      await this.prisma.session.updateMany({
        where: {
          OR: [{ refreshToken: hashed }, { refreshToken: rawRefreshToken }],
        },
        data: {
          revokedAt: new Date(),
          revokeReason: 'USER_LOGOUT',
        },
      });
    } else if (sessionId) {
      await this.prisma.session
        .update({
          where: { id: sessionId },
          data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' },
        })
        .catch(() => {});
    }
    return { loggedOut: true };
  }

  // ==========================================
  // RFC 6238 Two-Factor Authentication (TOTP)
  // ==========================================

  async setupTwoFactor(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const secret = generateTotpSecret(20);
    const encrypted = encryptSecret(secret);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorSecret: encrypted,
      },
    });

    const otpauthUri = buildTotpOtpAuthUri({
      secret,
      accountEmail: user.email,
      issuer: 'CONVOZA',
    });

    return {
      secret,
      otpauthUri,
      accountEmail: user.email,
      issuer: 'CONVOZA',
      alreadyEnabled: user.twoFactorEnabled,
    };
  }

  async enableTwoFactor(userId: string, dto: EnableTwoFactorDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorSecret) {
      throw new BadRequestException('Start authenticator setup first to generate a QR secret');
    }

    const secretBase32 = decryptSecret(user.twoFactorSecret);
    const check = verifyTotpCode(secretBase32, dto.code);
    if (!check.valid || check.matchedStep === undefined) {
      throw new BadRequestException(
        'The 6-digit code did not match. Ensure your phone clock is set automatically and try again.'
      );
    }

    const firstUse = await this.redisSecurity.markSingleUseToken(
      'totp',
      `${userId}:${check.matchedStep}`,
      95
    );
    if (!firstUse) {
      throw new BadRequestException('This 6-digit code was already used. Wait for the next code.');
    }

    const { plainCodes, hashedCodes } = generateRecoveryCodes(8);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: true,
        twoFactorRecoveryHashes: hashedCodes,
      },
    });

    await this.securityAudit.record({
      action: SecurityAuditAction.TWO_FACTOR_ENABLED,
      resource: 'User',
      resourceId: userId,
      userId,
      ipAddress,
    });

    return {
      twoFactorEnabled: true,
      recoveryCodes: plainCodes, // Displayed ONCE for user to save
    };
  }

  async disableTwoFactor(userId: string, dto: DisableTwoFactorDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const { valid } = await this.verifyPasswordWithUpgrade(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    await this.verifySecondFactorOrThrow(user, dto.code, ipAddress || '127.0.0.1');

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorRecoveryHashes: [],
      },
    });

    await this.securityAudit.record({
      action: SecurityAuditAction.TWO_FACTOR_DISABLED,
      resource: 'User',
      resourceId: userId,
      userId,
      ipAddress,
    });

    return { twoFactorEnabled: false };
  }

  // ==========================================
  // Forgot Password / Reset Password (SHA-256 One-Time Token)
  // ==========================================

  async forgotPassword(dto: ForgotPasswordDto, ipAddress?: string) {
    const emailNorm = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email: emailNorm } });

    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expires = new Date(Date.now() + 20 * 60 * 1000); // 20 minutes

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          resetToken: tokenHash,
          resetTokenExp: expires,
        },
      });

      await this.securityAudit.record({
        action: SecurityAuditAction.PASSWORD_RESET_REQUESTED,
        resource: 'User',
        resourceId: user.id,
        userId: user.id,
        ipAddress,
      });
    } else {
      // Constant-time dummy work to prevent email timing enumeration
      await this.getDummyArgonHash();
    }

    return {
      sent: true,
      message:
        'If an account exists for that email address, password reset instructions have been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto, ipAddress?: string) {
    this.assertPasswordStrength(dto.newPassword);
    const tokenHash = crypto.createHash('sha256').update(dto.token.trim()).digest('hex');

    const user = await this.prisma.user.findFirst({
      where: {
        resetToken: tokenHash,
        resetTokenExp: { gt: new Date() },
        isActive: true,
      },
    });

    if (!user) {
      throw new BadRequestException('This password reset link is invalid or has expired.');
    }

    const newHash = await this.hashPassword(dto.newPassword);
    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          resetToken: null,
          resetTokenExp: null,
          passwordChangedAt: now,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      }),
      // Revoke every active session immediately on password reset
      this.prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'PASSWORD_RESET' },
      }),
    ]);

    await this.securityAudit.record({
      action: SecurityAuditAction.PASSWORD_RESET_COMPLETED,
      resource: 'User',
      resourceId: user.id,
      userId: user.id,
      ipAddress,
    });

    return { reset: true, message: 'Your password has been updated. Please sign in.' };
  }

  // ==========================================
  // Active Signed-In Devices & Security Activity
  // ==========================================

  async listActiveSessions(userId: string, currentSessionId?: string | null) {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastActiveAt: 'desc' },
      select: {
        id: true,
        deviceLabel: true,
        userAgent: true,
        ipAddress: true,
        lastActiveAt: true,
        createdAt: true,
        expiresAt: true,
      },
    });

    return sessions.map((s) => ({
      ...s,
      deviceLabel: s.deviceLabel || parseDeviceLabel(s.userAgent || ''),
      isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
    }));
  }

  async revokeSpecificSession(userId: string, sessionId: string, ipAddress?: string) {
    const updated = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'REVOKED_BY_USER' },
    });

    if (updated.count === 0) {
      throw new NotFoundException('Active device session not found');
    }

    await this.securityAudit.record({
      action: SecurityAuditAction.SESSION_REVOKED,
      resource: 'Session',
      resourceId: sessionId,
      userId,
      ipAddress,
    });

    return { revoked: true };
  }

  async revokeAllOtherSessions(
    userId: string,
    currentSessionId?: string | null,
    ipAddress?: string
  ) {
    const result = await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
      },
      data: {
        revokedAt: new Date(),
        revokeReason: 'SIGN_OUT_OTHER_DEVICES',
      },
    });

    await this.securityAudit.record({
      action: SecurityAuditAction.ALL_SESSIONS_REVOKED,
      resource: 'User',
      resourceId: userId,
      userId,
      ipAddress,
      metadata: { revokedCount: result.count },
    });

    return { revokedCount: result.count };
  }

  async getSecurityLogs(userId: string, organizationId?: string) {
    return this.prisma.auditLog.findMany({
      where: organizationId
        ? { OR: [{ organizationId }, { userId }] }
        : { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        action: true,
        resource: true,
        ipAddress: true,
        metadata: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    });
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        isSuperAdmin: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        memberships: {
          where: { isActive: true },
          include: {
            organization: {
              include: {
                subscription: {
                  include: {
                    plan: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    return user;
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    currentSessionId?: string | null,
    ipAddress?: string
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const updateData: any = {};

    if (dto.name && dto.name.trim()) {
      updateData.name = dto.name.trim();
    }
    if (dto.phone !== undefined) {
      updateData.phone = dto.phone?.trim() || null;
    }
    if (dto.email && dto.email.toLowerCase().trim() !== user.email) {
      const newEmail = dto.email.toLowerCase().trim();
      const taken = await this.prisma.user.findUnique({ where: { email: newEmail } });
      if (taken) {
        throw new ConflictException('That email address is already in use');
      }
      updateData.email = newEmail;
    }

    let changedPassword = false;
    if (dto.newPassword) {
      if (!dto.currentPassword) {
        throw new BadRequestException('Current password is required to set a new password');
      }
      this.assertPasswordStrength(dto.newPassword);
      const { valid } = await this.verifyPasswordWithUpgrade(
        dto.currentPassword,
        user.passwordHash
      );
      if (!valid) {
        throw new UnauthorizedException('Current password is incorrect');
      }
      updateData.passwordHash = await this.hashPassword(dto.newPassword);
      updateData.passwordChangedAt = new Date();
      changedPassword = true;
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        isSuperAdmin: true,
        twoFactorEnabled: true,
      },
    });

    if (changedPassword) {
      // Automatically revoke all other signed-in devices upon password change
      await this.prisma.session.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
        },
        data: {
          revokedAt: new Date(),
          revokeReason: 'PASSWORD_CHANGED',
        },
      });

      await this.securityAudit.record({
        action: SecurityAuditAction.PASSWORD_CHANGED,
        resource: 'User',
        resourceId: userId,
        userId,
        ipAddress,
      });
    }

    return updatedUser;
  }

  private async generateTokens(
    userId: string,
    email: string,
    sessionId: string,
    rawRefreshToken: string
  ) {
    const payload = { sub: userId, email, sid: sessionId };

    // Short-lived 15-minute Access JWT (paired with 7-day HttpOnly rotating Refresh Cookie)
    const expiresInSetting = process.env.JWT_EXPIRATION || '15m';
    const accessToken = this.jwtService.sign(payload, {
      secret: this.getJwtSecret(),
      expiresIn: expiresInSetting as any,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }

  private async storeSession(
    userId: string,
    rawRefreshToken: string,
    ipAddress?: string,
    userAgent?: string
  ) {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const deviceLabel = parseDeviceLabel(userAgent);

    return this.prisma.session.create({
      data: {
        userId,
        refreshToken: this.hashRefreshToken(rawRefreshToken),
        familyId: crypto.randomUUID(),
        deviceLabel,
        expiresAt,
        ipAddress,
        userAgent,
      },
    });
  }
}
