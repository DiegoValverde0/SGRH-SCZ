import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
import { SeguimientoService } from './seguimiento.service';

@Controller('seguimiento')
export class SeguimientoController {
  constructor(private readonly seguimientoService: SeguimientoService) {}

  @Get('contratos/:contratoId')
  @RequireAction(
    AccionSistema.REGISTRAR_SEGUIMIENTO,
    AccionSistema.CARGAR_EVIDENCIA_SEGUIMIENTO,
  )
  obtenerSeguimientoContrato(
    @Param('contratoId') contratoId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.seguimientoService.obtenerSeguimientoContrato(contratoId, user);
  }

  @Post('hitos/:hitoId/reporte')
  @RequireAction(AccionSistema.REGISTRAR_SEGUIMIENTO)
  registrarReporteHito(
    @Param('hitoId') hitoId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.seguimientoService.registrarReporteHito(hitoId, body, user);
  }

  @Post('hitos/verificar-atrasos')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.REGISTRAR_SEGUIMIENTO)
  verificarAtrasosHitos(@Body() body: unknown) {
    return this.seguimientoService.verificarAtrasosHitos(body);
  }

  @Get('alertas')
  @RequireAction(AccionSistema.REGISTRAR_SEGUIMIENTO)
  listarAlertas(@Query() query: Record<string, unknown>) {
    return this.seguimientoService.listarAlertas(query);
  }

  @Post('alertas')
  @HttpCode(HttpStatus.CREATED)
  @RequireAction(AccionSistema.REGISTRAR_SEGUIMIENTO)
  crearAlertaDenunciaExterna(@Body() body: unknown) {
    return this.seguimientoService.crearAlertaDenunciaExterna(body);
  }

  @Patch('alertas/:id/resolver')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.REGISTRAR_SEGUIMIENTO)
  resolverAlerta(@Param('id') id: string, @Body() body: unknown) {
    return this.seguimientoService.resolverAlerta(id, body);
  }

  @Post('verificar-esterilizaciones')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.REGISTRAR_SEGUIMIENTO)
  verificarEsterilizaciones(@Body() body: unknown) {
    return this.seguimientoService.verificarEsterilizaciones(body);
  }

  @Get('revocatorias')
  @RequireAction(AccionSistema.REGISTRAR_SEGUIMIENTO)
  listarRevocatorias(@Query() query: Record<string, unknown>) {
    return this.seguimientoService.listarRevocatorias(query);
  }

  @Post('revocatorias')
  @RequireAction(AccionSistema.ABRIR_REVOCATORIA)
  abrirRevocatoria(@Body() body: unknown) {
    return this.seguimientoService.abrirRevocatoria(body);
  }

  @Post('revocatorias/:id/ejecutar')
  @RequireAction(AccionSistema.ABRIR_REVOCATORIA)
  ejecutarRevocatoria(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.seguimientoService.ejecutarRevocatoria(id, body, user);
  }
}
