import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AccionSistema } from '@sgrh/domain';
import type { AuthenticatedUser } from '../types/auth-user.type';

export const IS_PUBLIC_KEY = 'sgrh:isPublic';
export const REQUIRED_ACTION_KEY = 'sgrh:requiredAction';

export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Declara la política RBAC (evaluada mediante RbacAuthorizationContext / Strategy)
 * exigida para invocar el endpoint.
 */
export const RequireAction = (
  ...actions: readonly AccionSistema[]
): MethodDecorator & ClassDecorator => SetMetadata(REQUIRED_ACTION_KEY, actions);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return request.user;
  },
);
