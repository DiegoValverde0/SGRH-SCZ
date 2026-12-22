import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import { DomainValidationError } from '@sgrh/domain';
import {
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators';
import {
  ensureObject,
  requireString,
} from '../../common/pipes/validation.helpers';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import {
  AuthService,
  type LoginResponse,
  type RegisterPostulanteResponse,
  type UserProfile,
} from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() rawBody: unknown): Promise<LoginResponse> {
    const body = ensureObject(rawBody);
    const email = requireString(body, 'email', 180);
    const password = body.password;
    if (
      typeof password !== 'string' ||
      password.length === 0 ||
      password.length > 256
    ) {
      throw new DomainValidationError("El campo 'password' es obligatorio.");
    }
    return this.authService.login(email, password);
  }

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() rawBody: unknown,
  ): Promise<RegisterPostulanteResponse> {
    return this.authService.registerPostulante(rawBody);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser): Promise<UserProfile> {
    return this.authService.getProfile(user.id);
  }
}
