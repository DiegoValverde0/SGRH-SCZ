import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AccionSistema } from '@sgrh/domain';
import {
  CurrentUser,
  RequireAction,
} from '../../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
@RequireAction(AccionSistema.GESTIONAR_USUARIOS)
export class UsuariosController {
  constructor(
    @Inject(UsuariosService) private readonly usuariosService: UsuariosService,
  ) {}

  @Get()
  listarUsuarios(
    @Query('rol') rol?: string,
    @Query('activo') activo?: string,
  ) {
    return this.usuariosService.listarUsuarios({ rol, activo });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  crearUsuario(@Body() body: unknown) {
    return this.usuariosService.crearUsuario(body);
  }

  @Patch(':id/estado')
  @HttpCode(HttpStatus.OK)
  actualizarEstado(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usuariosService.actualizarEstado(id, body, user);
  }
}
