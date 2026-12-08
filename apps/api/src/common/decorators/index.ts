import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { UserRole, ApiKeyScope } from '@convoza/shared-types';
import { ROLES_KEY } from '../guards/roles.guard';

export const API_KEY_SCOPES_KEY = 'convoza_api_key_scopes';

export const CurrentUser = createParamDecorator((data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  return request.user;
});

export const CurrentOrg = createParamDecorator((data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  return request.organization;
});

export const CurrentMembership = createParamDecorator((data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  return request.membership;
});

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const RequireApiKeyScope = (...scopes: (ApiKeyScope | string)[]) =>
  SetMetadata(API_KEY_SCOPES_KEY, scopes);

