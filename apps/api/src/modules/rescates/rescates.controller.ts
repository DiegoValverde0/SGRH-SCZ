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
  Put,
  Query,
} from '@nestjs/common';
import { AccionSistema } from '@sgrh/domain';
import {
  CurrentUser,
  RequireAction,
} from '../../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { RescatesService } from './rescates.service';

@Controller('rescates')
export class RescatesController {
  constructor(
    @Inject(RescatesService) private readonly rescatesService: RescatesService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.CREAR_RESCATE)
  crearRescate(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rescatesService.crearRescate(body, user);
  }

  @Get()
  @RequireAction(
    AccionSistema.CREAR_RESCATE,
    AccionSistema.ASIGNAR_HOGAR_TEMPORAL,
  )
  listarReportes(
    @Query('urgencia') urgencia?: string,
    @Query('estado_reporte') estado_reporte?: string,
  ) {
    return this.rescatesService.listarReportes({ urgencia, estado_reporte });
  }

  @Patch(':id/estado')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.CREAR_RESCATE)
  actualizarEstadoReporte(@Param('id') id: string, @Body() body: unknown) {
    return this.rescatesService.actualizarEstadoReporte(id, body);
  }
}

@Controller('animales')
export class AnimalesController {
  constructor(
    @Inject(RescatesService) private readonly rescatesService: RescatesService,
  ) {}

  @Get()
  @RequireAction(AccionSistema.VER_CATALOGO_ANIMALES)
  listarAnimales(
    @Query('especie') especie?: string,
    @Query('estado_actual') estado_actual?: string,
  ) {
    return this.rescatesService.listarAnimales({ especie, estado_actual });
  }

  @Get(':id')
  @RequireAction(AccionSistema.VER_CATALOGO_ANIMALES)
  obtenerAnimal(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rescatesService.obtenerAnimal(id, user);
  }

  @Put(':id/ficha')
  @RequireAction(AccionSistema.CREAR_RESCATE, AccionSistema.REGISTRAR_VACUNA)
  guardarFicha(@Param('id') id: string, @Body() body: unknown) {
    return this.rescatesService.guardarFicha(id, body);
  }

  @Post(':id/evaluacion-conductual')
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.CREAR_RESCATE, AccionSistema.EVALUAR_SOLICITUD)
  registrarEvaluacionConductual(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rescatesService.registrarEvaluacionConductual(id, body, user);
  }

  @Post(':id/transicion')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.CREAR_RESCATE, AccionSistema.ABRIR_REVOCATORIA)
  transicionarEstado(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rescatesService.transicionarEstado(id, body, user);
  }
}
