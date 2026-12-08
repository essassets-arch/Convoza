import {
  Controller,
  Post,
  Patch,
  Get,
  Delete,
  Param,
  Query,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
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
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';
import { RedisSecurityService } from '../../common/security/redis-security.service';
import { BotShieldService } from '../../common/security/bot-shield.service';
import {
  ADMIN_REFRESH_COOKIE,
  WORKSPACE_REFRESH_COOKIE,
  CSRF_COOKIE_NAME,
  clearAuthCookies,
  generateSignedCsrfToken,
  parseCookieHeader,
  resolveAuthSurface,
  setAuthCookies,
} from '../../common/security/cookie-auth.util';

@ApiTags('Authentication & Security')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly redisSecurity: RedisSecurityService,
    private readonly botShield: BotShieldService
  ) {}

  @Get('bot-challenge')
  @ApiOperation({ summary: 'Retrieve Turnstile sitekey or cryptographic Proof-of-Work challenge' })
  async getBotChallenge(
    @Query('action') action: string,
    @Query('email') email: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    await this.redisSecurity.consumePublicEndpointLimit(clientIp, res);
    const challenge = this.botShield.issueChallenge(action || 'auth', clientIp);

    let requiredForLogin = this.botShield.isTurnstileConfigured();
    if (!requiredForLogin && email) {
      requiredForLogin = await this.redisSecurity.shouldRequireLoginChallenge(
        clientIp,
        email.toLowerCase().trim()
      );
    }

    return {
      ...challenge,
      requiredForLogin,
    };
  }

  @Get('csrf')
  @ApiOperation({ summary: 'Issue or refresh signed CSRF cookie token' })
  getCsrf(@Res({ passthrough: true }) res: Response) {
    const csrfToken = generateSignedCsrfToken();
    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    return { csrfToken };
  }

  @Post('register')
  @ApiOperation({ summary: 'Register a new user and organization' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    await this.redisSecurity.consumeRegisterLimit(clientIp, res);
    await this.botShield.verifyHumanOrThrow({
      action: 'register',
      clientIp,
      turnstileToken: dto.cfTurnstileResponse,
      powSolution: dto.powSolution,
    });

    const result = await this.authService.register(dto, clientIp, req.headers['user-agent']);
    const surface = resolveAuthSurface(req);
    const csrfToken = setAuthCookies(
      res,
      surface,
      result.tokens.accessToken,
      result.tokens.refreshToken
    );

    return {
      ...result,
      csrfToken,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate user with email, password, and adaptive bot protection' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    const emailNorm = dto.email.toLowerCase().trim();

    const needsBotCheck =
      this.botShield.isTurnstileConfigured() ||
      (await this.redisSecurity.shouldRequireLoginChallenge(clientIp, emailNorm));

    if (needsBotCheck) {
      await this.botShield.verifyHumanOrThrow({
        action: 'login',
        clientIp,
        turnstileToken: dto.cfTurnstileResponse,
        powSolution: dto.powSolution,
      });
    }

    const result: any = await this.authService.login(
      dto,
      clientIp,
      req.headers['user-agent'],
      res
    );

    if (result.mfaRequired) {
      return result;
    }

    const surface = resolveAuthSurface(req);
    const csrfToken = setAuthCookies(
      res,
      surface,
      result.tokens.accessToken,
      result.tokens.refreshToken
    );

    return {
      ...result,
      csrfToken,
    };
  }

  @Post('2fa/verify-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete 2-step sign-in using 6-digit authenticator or recovery code' })
  async verifyTwoFactorLogin(
    @Body() dto: VerifyTwoFactorLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    const result = await this.authService.verifyTwoFactorLogin(
      dto,
      clientIp,
      req.headers['user-agent'],
      res
    );

    const surface = resolveAuthSurface(req);
    const csrfToken = setAuthCookies(
      res,
      surface,
      result.tokens.accessToken,
      result.tokens.refreshToken
    );

    return {
      ...result,
      csrfToken,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token with theft-reuse detection' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    const surface = resolveAuthSurface(req);
    const cookies =
      (req as any).cookies && Object.keys((req as any).cookies).length > 0
        ? (req as any).cookies
        : parseCookieHeader(req.headers.cookie);

    const rawRefresh =
      dto?.refreshToken ||
      (surface === 'admin'
        ? cookies[ADMIN_REFRESH_COOKIE] || cookies[WORKSPACE_REFRESH_COOKIE]
        : cookies[WORKSPACE_REFRESH_COOKIE] || cookies[ADMIN_REFRESH_COOKIE]) ||
      '';

    try {
      const tokens = await this.authService.refreshToken(
        rawRefresh,
        clientIp,
        req.headers['user-agent']
      );
      const csrfToken = setAuthCookies(res, surface, tokens.accessToken, tokens.refreshToken);
      return {
        ...tokens,
        csrfToken,
      };
    } catch (err) {
      clearAuthCookies(res, surface);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign out and revoke current session cookies' })
  async logout(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const surface = resolveAuthSurface(req);
    const cookies =
      (req as any).cookies && Object.keys((req as any).cookies).length > 0
        ? (req as any).cookies
        : parseCookieHeader(req.headers.cookie);

    const rawRefresh =
      dto?.refreshToken ||
      (surface === 'admin' ? cookies[ADMIN_REFRESH_COOKIE] : cookies[WORKSPACE_REFRESH_COOKIE]) ||
      '';

    clearAuthCookies(res, surface);
    return this.authService.logout(rawRefresh);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a time-limited one-time password reset link' })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    await this.redisSecurity.consumeForgotPasswordLimit(
      clientIp,
      dto.email.toLowerCase().trim(),
      res
    );
    await this.botShield.verifyHumanOrThrow({
      action: 'forgot_password',
      clientIp,
      turnstileToken: dto.cfTurnstileResponse,
      powSolution: dto.powSolution,
    });
    return this.authService.forgotPassword(dto, clientIp);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with one-time token and revoke all active sessions' })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const clientIp = this.redisSecurity.getTrustedClientIp(req);
    clearAuthCookies(res);
    return this.authService.resetPassword(dto, clientIp);
  }

  @Post('2fa/setup')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate encrypted TOTP authenticator secret and QR setup URI' })
  async setupTwoFactor(@CurrentUser() user: any) {
    return this.authService.setupTwoFactor(user.id);
  }

  @Post('2fa/enable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify first 6-digit TOTP code and activate 2FA with 8 backup codes' })
  async enableTwoFactor(
    @CurrentUser() user: any,
    @Body() dto: EnableTwoFactorDto,
    @Req() req: Request
  ) {
    return this.authService.enableTwoFactor(
      user.id,
      dto,
      this.redisSecurity.getTrustedClientIp(req)
    );
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Disable TOTP 2FA using current password and authenticator code' })
  async disableTwoFactor(
    @CurrentUser() user: any,
    @Body() dto: DisableTwoFactorDto,
    @Req() req: Request
  ) {
    return this.authService.disableTwoFactor(
      user.id,
      dto,
      this.redisSecurity.getTrustedClientIp(req)
    );
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all active signed-in devices for current user' })
  async getSessions(@CurrentUser() user: any) {
    return this.authService.listActiveSessions(user.id, user.currentSessionId);
  }

  @Delete('sessions/:sessionId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sign out a specific active device session' })
  async revokeSession(
    @CurrentUser() user: any,
    @Param('sessionId') sessionId: string,
    @Req() req: Request
  ) {
    return this.authService.revokeSpecificSession(
      user.id,
      sessionId,
      this.redisSecurity.getTrustedClientIp(req)
    );
  }

  @Post('sessions/revoke-others')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign out all other devices except current session' })
  async revokeOtherSessions(@CurrentUser() user: any, @Req() req: Request) {
    return this.authService.revokeAllOtherSessions(
      user.id,
      user.currentSessionId,
      this.redisSecurity.getTrustedClientIp(req)
    );
  }

  @Get('security-logs')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Fetch recent security activity events for user and workspace' })
  async getSecurityLogs(@CurrentUser() user: any, @Req() req: Request) {
    const orgId = String(req.headers['x-organization-id'] || '').trim() || undefined;
    return this.authService.getSecurityLogs(user.id, orgId);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user profile and memberships' })
  async getMe(@CurrentUser() user: any) {
    return this.authService.getMe(user.id);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update current user profile or password' })
  async updateProfile(
    @CurrentUser() user: any,
    @Body() dto: UpdateProfileDto,
    @Req() req: Request
  ) {
    return this.authService.updateProfile(
      user.id,
      dto,
      user.currentSessionId,
      this.redisSecurity.getTrustedClientIp(req)
    );
  }
}
