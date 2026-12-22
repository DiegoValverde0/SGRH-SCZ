import { Injectable } from '@nestjs/common';
import { and, count, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import {
  EstadoAlertaBienestar,
  EstadoAnimal,
  EstadoHabilitacionHogar,
  EstadoHitoSeguimiento,
  SeveridadAlerta,
} from '@sgrh/domain';
import { DatabaseService } from '../../database/database.service';
import {
  alertaRiesgoBienestar,
  animalRescatado,
  calendarioSeguimiento,
  capacidadHogar,
  voluntarioHogarPaso,
} from '../../db/schema';

export interface DashboardKpisDTO {
  readonly total_animales: number;
  readonly animales_por_estado: Record<EstadoAnimal, number>;
  readonly cupos_hogares_ocupados: number;
  readonly capacidad_hogares_total: number;
  readonly cumplimiento_seguimiento_pct: number;
  readonly alertas_abiertas_alta_critica: number;
}

@Injectable()
export class DashboardService {
  constructor(private readonly database: DatabaseService) {}

  async obtenerKpis(): Promise<DashboardKpisDTO> {
    const [
      conteosEstado,
      [capacidadAgregada],
      [seguimientoAgregado],
      [alertasAgregadas],
    ] = await Promise.all([
      this.database.db
        .select({
          estado_actual: animalRescatado.estado_actual,
          total: count(),
        })
        .from(animalRescatado)
        .where(isNull(animalRescatado.eliminado_en))
        .groupBy(animalRescatado.estado_actual),

      this.database.db
        .select({
          cupos_ocupados: sql<number>`COALESCE(SUM(${capacidadHogar.cupos_ocupados_actuales}), 0)::int`,
          capacidad_total: sql<number>`COALESCE(SUM(${capacidadHogar.capacidad_maxima_total}), 0)::int`,
        })
        .from(capacidadHogar)
        .innerJoin(
          voluntarioHogarPaso,
          eq(capacidadHogar.voluntario_hogar_id, voluntarioHogarPaso.id),
        )
        .where(
          eq(
            voluntarioHogarPaso.estado_habilitacion,
            EstadoHabilitacionHogar.Activo,
          ),
        ),

      this.database.db
        .select({
          total_hitos: count(),
          cumplidos: sql<number>`COALESCE(SUM(CASE WHEN ${eq(calendarioSeguimiento.estado_hito, EstadoHitoSeguimiento.Cumplido)} THEN 1 ELSE 0 END), 0)::int`,
        })
        .from(calendarioSeguimiento)
        .where(
          ne(
            calendarioSeguimiento.estado_hito,
            EstadoHitoSeguimiento.Cancelado,
          ),
        ),

      this.database.db
        .select({ total: count() })
        .from(alertaRiesgoBienestar)
        .where(
          and(
            eq(
              alertaRiesgoBienestar.estado_alerta,
              EstadoAlertaBienestar.Abierta,
            ),
            inArray(alertaRiesgoBienestar.severidad, [
              SeveridadAlerta.Alta,
              SeveridadAlerta.Critica,
            ]),
          ),
        ),
    ]);

    const animalesPorEstado: Record<EstadoAnimal, number> = {
      [EstadoAnimal.Reportado]: 0,
      [EstadoAnimal.EnCuarentena]: 0,
      [EstadoAnimal.EnTratamiento]: 0,
      [EstadoAnimal.ListoParaAdopcion]: 0,
      [EstadoAnimal.EnProcesoAdopcion]: 0,
      [EstadoAnimal.Adoptado]: 0,
      [EstadoAnimal.CerradoExitoso]: 0,
    };

    let totalAnimales = 0;
    for (const row of conteosEstado) {
      const cantidad = Number(row.total);
      animalesPorEstado[row.estado_actual] = cantidad;
      totalAnimales += cantidad;
    }

    const totalHitos = Number(seguimientoAgregado?.total_hitos ?? 0);
    const hitosCumplidos = Number(seguimientoAgregado?.cumplidos ?? 0);
    const cumplimientoPct =
      totalHitos > 0
        ? Math.round((hitosCumplidos / totalHitos) * 10000) / 100
        : 0;

    return {
      total_animales: totalAnimales,
      animales_por_estado: animalesPorEstado,
      cupos_hogares_ocupados: Number(capacidadAgregada?.cupos_ocupados ?? 0),
      capacidad_hogares_total: Number(capacidadAgregada?.capacidad_total ?? 0),
      cumplimiento_seguimiento_pct: cumplimientoPct,
      alertas_abiertas_alta_critica: Number(alertasAgregadas?.total ?? 0),
    };
  }
}
