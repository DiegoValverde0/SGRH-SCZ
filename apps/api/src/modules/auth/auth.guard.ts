import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { AuthService } from './auth.service';

interface RequestWithAuth {
  headers?: {
    authorization?: string;
  };
  user?: AuthenticatedUser;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const authHeader = request.headers?.authorization;
    if (typeof authHeader !== 'string') {
      throw new UnauthorizedException('Token Bearer requerido.');
    }

    const match = /^Bearer\s+(\S+)$/.exec(authHeader.trim());
    if (!match || !match[1]) {
      throw new UnauthorizedException('Encabezado Authorization inválido.');
    }

    request.user = this.authService.verifyToken(match[1]);
    return true;
  }
}
