import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AccionSistema,
  type ContratoVerificacionPublicaDTO,
} from '@sgrh/domain';
import {
  CurrentUser,
  Public,
  RequireAction,
} from '../../common/decorators/auth.decorators';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { AdopcionesService } from './adopciones.service';

@Controller()
export class AdopcionesController {
  constructor(private readonly adopcionesService: AdopcionesService) {}

  @Post('solicitudes-adopcion')
  @RequireAction(
    AccionSistema.CREAR_SOLICITUD_ADOPCION,
    AccionSistema.EVALUAR_SOLICITUD,
  )
  crearSolicitud(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.crearSolicitud(body, user);
  }

  @Get('solicitudes-adopcion')
  @RequireAction(AccionSistema.LISTAR_SOLICITUDES_ADOPCION)
  listarSolicitudes(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.listarSolicitudes(query, user);
  }

  @Post('solicitudes-adopcion/:id/retirar')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.RETIRAR_SOLICITUD_PROPIA)
  retirarSolicitud(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.retirarSolicitud(id, body, user);
  }

  @Post('solicitudes-adopcion/:id/cuestionario')
  @HttpCode(HttpStatus.OK)
  @RequireAction(
    AccionSistema.ENVIAR_CUESTIONARIO_PROPIO,
    AccionSistema.EVALUAR_SOLICITUD,
  )
  enviarCuestionario(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.enviarCuestionario(id, body, user);
  }

  @Post('solicitudes-adopcion/:id/visita-domiciliaria')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.REGISTRAR_VISITA_DOMICILIARIA)
  registrarVisitaDomiciliaria(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.registrarVisitaDomiciliaria(id, body, user);
  }

  @Post('solicitudes-adopcion/:id/aprobar')
  @HttpCode(HttpStatus.OK)
  @RequireAction(AccionSistema.APROBAR_SOLICITUD)
  aprobarSolicitud(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.aprobarSolicitud(id, user);
  }

  @Post('solicitudes-adopcion/:id/contrato')
  @RequireAction(AccionSistema.GENERAR_CONTRATO)
  generarContrato(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.generarContrato(id, body, user);
  }

  @Get('contratos')
  @RequireAction(
    AccionSistema.EVALUAR_SOLICITUD,
    AccionSistema.GENERAR_CONTRATO,
    AccionSistema.REGISTRAR_SEGUIMIENTO,
    AccionSistema.CREAR_SOLICITUD_ADOPCION,
  )
  listarContratos(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adopcionesService.listarContratos(query, user);
  }

  @Get('contratos/:id/pdf')
  @RequireAction(
    AccionSistema.EVALUAR_SOLICITUD,
    AccionSistema.GENERAR_CONTRATO,
    AccionSistema.REGISTRAR_SEGUIMIENTO,
    AccionSistema.CREAR_SOLICITUD_ADOPCION,
  )
  async descargarContratoPdf(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { filename, buffer } =
      await this.adopcionesService.generarContratoPdf(id, user);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': String(buffer.length),
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(buffer);
  }

  @Public()
  @Get('contratos/verificar/:hashQr')
  verificarContratoPublicoQr(
    @Param('hashQr') hashQr: string,
  ): Promise<ContratoVerificacionPublicaDTO> {
    return this.adopcionesService.verificarContratoPublicoQr(hashQr);
  }
}
