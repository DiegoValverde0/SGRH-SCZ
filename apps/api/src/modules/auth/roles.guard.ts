import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AccionSistema, RbacAuthorizationContext } from '@sgrh/domain';
import {
  IS_PUBLIC_KEY,
  REQUIRED_ACTION_KEY,
} from '../../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { RBAC_CONTEXT } from '../strategies/strategy-tokens';

interface RequestWithUser {
  user?: AuthenticatedUser;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RBAC_CONTEXT) private readonly rbacContext: RbacAuthorizationContext,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('Autenticación requerida.');
    }

    const requiredActions = this.reflector.getAllAndOverride<
      readonly AccionSistema[] | undefined
    >(REQUIRED_ACTION_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredActions || requiredActions.length === 0) {
      return true;
    }

    const isAllowed = requiredActions.some((action) =>
      this.rbacContext.isAllowed(user.rol, action),
    );
    if (!isAllowed) {
      this.rbacContext.assertAllowed(user.rol, requiredActions[0]);
    }

    return true;
  }
}
