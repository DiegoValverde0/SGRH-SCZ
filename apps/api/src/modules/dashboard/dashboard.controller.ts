import { Controller, Get } from '@nestjs/common';
import { AccionSistema } from '@sgrh/domain';
import { RequireAction } from '../../common/decorators/auth.decorators';
import { DashboardService, type DashboardKpisDTO } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('kpis')
  @RequireAction(
    AccionSistema.CREAR_RESCATE,
    AccionSistema.ASIGNAR_HOGAR_TEMPORAL,
    AccionSistema.EVALUAR_SOLICITUD,
    AccionSistema.REGISTRAR_SEGUIMIENTO,
  )
  obtenerKpis(): Promise<DashboardKpisDTO> {
    return this.dashboardService.obtenerKpis();
  }
}
