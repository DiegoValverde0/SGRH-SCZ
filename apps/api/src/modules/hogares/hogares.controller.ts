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
import { HogaresService } from './hogares.service';

@Controller('hogares')
export class HogaresController {
  constructor(
    @Inject(HogaresService) private readonly hogaresService: HogaresService,
  ) {}

  @Get()
  @RequireAction(
    AccionSistema.ASIGNAR_HOGAR_TEMPORAL,
    AccionSistema.VER_DATOS_PERSONALES,
  )
  listarHogares(
    @Query('soloConCupoLibre') soloConCupoLibre: string | undefined,
    @Query('aceptaCuarentena') aceptaCuarentena: string | undefined,
    @Query('especie') especie: string | undefined,
    @Query('estrategiaRanking') estrategiaRanking: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hogaresService.listarHogares(
      {
        soloConCupoLibre,
        aceptaCuarentena,
        especie,
        estrategiaRanking,
      },
      user,
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.ASIGNAR_HOGAR_TEMPORAL)
  crearHogar(@Body() body: unknown) {
    return this.hogaresService.crearHogar(body);
  }

  @Patch(':id/capacidad')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.ASIGNAR_HOGAR_TEMPORAL)
  actualizarCapacidad(@Param('id') id: string, @Body() body: unknown) {
    return this.hogaresService.actualizarCapacidad(id, body);
  }

  @Get('elegibles/:animalId')
  @RequireAction(AccionSistema.ASIGNAR_HOGAR_TEMPORAL)
  buscarHogaresElegibles(
    @Param('animalId') animalId: string,
    @Query('estrategiaRanking') estrategiaRanking: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hogaresService.buscarHogaresElegibles(
      animalId,
      { estrategiaRanking },
      user,
    );
  }
}

@Controller('asignaciones-hogar')
export class AsignacionesHogarController {
  constructor(
    @Inject(HogaresService) private readonly hogaresService: HogaresService,
  ) {}

  @Get()
  @RequireAction(
    AccionSistema.ASIGNAR_HOGAR_TEMPORAL,
    AccionSistema.REGISTRAR_BITACORA_HOGAR,
  )
  listarAsignaciones(
    @Query('animal_id') animal_id: string | undefined,
    @Query('estado_asignacion') estado_asignacion: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hogaresService.listarAsignaciones(
      { animal_id, estado_asignacion },
      user,
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.ASIGNAR_HOGAR_TEMPORAL)
  asignarHogar(@Body() body: unknown) {
    return this.hogaresService.asignarHogar(body);
  }

  @Post(':id/finalizar')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.ASIGNAR_HOGAR_TEMPORAL)
  finalizarAsignacion(@Param('id') id: string) {
    return this.hogaresService.finalizarAsignacion(id);
  }

  @Get(':id/bitacora')
  @RequireAction(
    AccionSistema.ASIGNAR_HOGAR_TEMPORAL,
    AccionSistema.REGISTRAR_BITACORA_HOGAR,
  )
  listarBitacora(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hogaresService.listarBitacora(id, user);
  }

  @Post(':id/bitacora')
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.REGISTRAR_BITACORA_HOGAR)
  registrarBitacora(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hogaresService.registrarBitacora(id, body, user);
  }

  @Post(':id/relevo')
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.SOLICITAR_RELEVO_HOGAR)
  solicitarRelevo(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hogaresService.solicitarRelevo(id, body, user);
  }
}

@Controller('relevos')
export class RelevosController {
  constructor(
    @Inject(HogaresService) private readonly hogaresService: HogaresService,
  ) {}

  @Get()
  @RequireAction(
    AccionSistema.ASIGNAR_HOGAR_TEMPORAL,
    AccionSistema.SOLICITAR_RELEVO_HOGAR,
  )
  listarRelevos(
    @Query('estado_solicitud') estado_solicitud: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hogaresService.listarRelevos({ estado_solicitud }, user);
  }

  @Post(':id/reasignar')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.ASIGNAR_HOGAR_TEMPORAL)
  reasignarRelevo(@Param('id') id: string, @Body() body: unknown) {
    return this.hogaresService.reasignarRelevo(id, body);
  }
}
