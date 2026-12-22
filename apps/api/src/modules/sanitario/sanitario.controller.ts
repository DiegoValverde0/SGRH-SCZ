import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import { AccionSistema } from '@sgrh/domain';
import {
  CurrentUser,
  RequireAction,
} from '../../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { SanitarioService } from './sanitario.service';

@Controller('animales')
export class SanitarioController {
  constructor(
    @Inject(SanitarioService)
    private readonly sanitarioService: SanitarioService,
  ) {}

  @Get(':id/protocolo-sanitario')
  @RequireAction(AccionSistema.VER_CATALOGO_ANIMALES)
  obtenerProtocoloAnimal(@Param('id') id: string) {
    return this.sanitarioService.obtenerProtocoloAnimal(id);
  }

  @Post(':id/vacunas')
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.REGISTRAR_VACUNA)
  registrarVacuna(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.sanitarioService.registrarVacuna(id, body, user);
  }

  @Post(':id/esterilizacion')
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.REGISTRAR_ESTERILIZACION)
  registrarEsterilizacion(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.sanitarioService.registrarEsterilizacion(id, body, user);
  }

  @Post(':id/alta-medica')
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.EMITIR_ALTA_MEDICA)
  emitirAltaMedica(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.sanitarioService.emitirAltaMedica(id, body, user);
  }

  @Post(':id/alta-medica/revocar')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.REVOCAR_ALTA_MEDICA)
  revocarAltaMedica(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.sanitarioService.revocarAltaMedica(id, body, user);
  }
}
