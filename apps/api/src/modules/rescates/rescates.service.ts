import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';
import {
  AnimalTransitionContext,
  assertTransicionReporteRescate,
  ConcurrencyConflictError,
  DomainValidationError,
  EspecieAnimal,
  EstadoAlertaBienestar,
  EstadoAnimal,
  EstadoContratoAdopcion,
  EstadoHitoSeguimiento,
  EstadoExpedienteRevocatoria,
  EstadoReporteRescate,
  EstadoSolicitudAdopcion,
  PrioridadRescateContext,
  RolUsuario,
  SexoAnimal,
  TamanoAnimal,
  UrgenciaRescate,
} from '@sgrh/domain';
import {
  ensureObject,
  optionalEnum,
  optionalSafeUrl,
  optionalString,
  requireBoolean,
  requireEnum,
  requireIntegerInRange,
  requireString,
  requireUuid,
} from '../../common/pipes/validation.helpers';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateUniqueCorrelativo } from '../../common/utils/code-generator.util';
import { DatabaseService } from '../../database/database.service';
import { schema } from '../../db';
import {
  ANIMAL_TRANSITION_CONTEXT,
  PRIORIDAD_RESCATE_CONTEXT,
} from '../strategies/strategy-tokens';

function requireSafeUrl(
  obj: Record<string, unknown>,
  field: string,
  maxLength = 500,
): string {
  const raw = requireString(obj, field, maxLength);
  const validated = optionalSafeUrl({ [field]: raw }, field, maxLength);
  if (validated === null) {
    throw new DomainValidationError(`El campo '${field}' es obligatorio.`);
  }
  return validated;
}

function optionalDecimalInRange(
  obj: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
  decimals: number,
): string | null {
  const value = obj[field];
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  ) {
    throw new DomainValidationError(
      `El campo '${field}' debe ser un número entre ${min} y ${max}.`,
    );
  }
  return value.toFixed(decimals);
}

function optionalPositiveInteger(
  obj: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = obj[field];
  if (value === undefined || value === null) {
    return undefined;
  }
  return requireIntegerInRange(obj, field, 1, 1_000_000);
}

export interface ListarReportesQuery {
  readonly urgencia?: string;
  readonly estado_reporte?: string;
}

export interface ListarAnimalesQuery {
  readonly especie?: string;
  readonly estado_actual?: string;
}

@Injectable()
export class RescatesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PRIORIDAD_RESCATE_CONTEXT)
    private readonly prioridadContext: PrioridadRescateContext,
    @Inject(ANIMAL_TRANSITION_CONTEXT)
    private readonly animalTransitionContext: AnimalTransitionContext,
  ) {}

  async crearRescate(rawBody: unknown, user: AuthenticatedUser) {
    const body = ensureObject(rawBody);

    const zona_ubicacion = requireString(body, 'zona_ubicacion', 120);
    const latitud = optionalDecimalInRange(body, 'latitud', -90, 90, 6);
    const longitud = optionalDecimalInRange(body, 'longitud', -180, 180, 6);
    const descripcion_situacion = requireString(
      body,
      'descripcion_situacion',
      4000,
    );
    const urgencia = requireEnum(body.urgencia, UrgenciaRescate, 'urgencia');
    const foto_inicial_url = optionalSafeUrl(body, 'foto_inicial_url', 500);

    const nombre_temporal = requireString(body, 'nombre_temporal', 100);
    const especie = requireEnum(body.especie, EspecieAnimal, 'especie');
    const raza_mestizaje = requireString(body, 'raza_mestizaje', 100);
    const sexo = requireEnum(body.sexo, SexoAnimal, 'sexo');
    const edad_estimada_meses = requireIntegerInRange(
      body,
      'edad_estimada_meses',
      0,
      360,
    );
    const tamano = requireEnum(body.tamano, TamanoAnimal, 'tamano');
    const motivo_ingreso =
      optionalString(body, 'motivo_ingreso', 1000) ??
      'Ingreso inmediato a cuarentena tras rescate.';

    const prioridad = this.prioridadContext.evaluarPrioridad(urgencia);

    return this.database.db.transaction(async (tx) => {
      const now = new Date();
      const [reporte] = await tx
        .insert(schema.reporteRescate)
        .values({
          codigo_reporte: generateUniqueCorrelativo('REP'),
          zona_ubicacion,
          latitud,
          longitud,
          descripcion_situacion,
          urgencia,
          estado_reporte: EstadoReporteRescate.Rescatado,
          foto_inicial_url,
          registrado_por_id: user.id,
          fecha_hora_reporte: now,
        })
        .returning();

      const [animal] = await tx
        .insert(schema.animalRescatado)
        .values({
          codigo_unico_animal: generateUniqueCorrelativo('SCZ'),
          nombre_temporal,
          especie,
          raza_mestizaje,
          sexo,
          edad_estimada_meses,
          tamano,
          estado_actual: EstadoAnimal.EnCuarentena,
          fecha_ingreso: now,
          reporte_rescate_id: reporte.id,
        })
        .returning();

      await tx.insert(schema.historialEstadoAnimal).values([
        {
          animal_id: animal.id,
          estado_anterior: null,
          estado_nuevo: EstadoAnimal.Reportado,
          fecha_cambio: now,
          motivo_cambio: `Registro de reporte de rescate ${reporte.codigo_reporte} (urgencia ${urgencia}).`,
          usuario_responsable_id: user.id,
        },
        {
          animal_id: animal.id,
          estado_anterior: EstadoAnimal.Reportado,
          estado_nuevo: EstadoAnimal.EnCuarentena,
          fecha_cambio: new Date(now.getTime() + 1),
          motivo_cambio: motivo_ingreso,
          usuario_responsable_id: user.id,
        },
      ]);

      return { reporte, animal, prioridad };
    });
  }

  async listarReportes(query: ListarReportesQuery) {
    const urgencia = optionalEnum(query.urgencia, UrgenciaRescate, 'urgencia');
    const estado_reporte = optionalEnum(
      query.estado_reporte,
      EstadoReporteRescate,
      'estado_reporte',
    );

    const conditions: SQL[] = [];
    if (urgencia) {
      conditions.push(eq(schema.reporteRescate.urgencia, urgencia));
    }
    if (estado_reporte) {
      conditions.push(eq(schema.reporteRescate.estado_reporte, estado_reporte));
    }

    return this.database.db
      .select()
      .from(schema.reporteRescate)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.reporteRescate.fecha_hora_reporte));
  }

  async actualizarEstadoReporte(rawId: string, rawBody: unknown) {
    const id = requireUuid(rawId, 'id');
    const body = ensureObject(rawBody);
    const estadoSiguiente = requireEnum(
      body.estado_reporte,
      EstadoReporteRescate,
      'estado_reporte',
    );

    return this.database.db.transaction(async (tx) => {
      const [reporte] = await tx
        .select()
        .from(schema.reporteRescate)
        .where(eq(schema.reporteRescate.id, id))
        .limit(1);

      if (!reporte) {
        throw new NotFoundException('Reporte de rescate no encontrado.');
      }

      assertTransicionReporteRescate(reporte.estado_reporte, estadoSiguiente);

      const [updated] = await tx
        .update(schema.reporteRescate)
        .set({
          estado_reporte: estadoSiguiente,
          actualizado_en: new Date(),
        })
        .where(
          and(
            eq(schema.reporteRescate.id, id),
            eq(schema.reporteRescate.estado_reporte, reporte.estado_reporte),
          ),
        )
        .returning();

      if (!updated) {
        throw new ConcurrencyConflictError(
          'El estado del reporte de rescate fue modificado concurrentemente.',
        );
      }

      return updated;
    });
  }

  async listarAnimales(query: ListarAnimalesQuery) {
    const especie = optionalEnum(query.especie, EspecieAnimal, 'especie');
    const estado_actual = optionalEnum(
      query.estado_actual,
      EstadoAnimal,
      'estado_actual',
    );

    const conditions: SQL[] = [isNull(schema.animalRescatado.eliminado_en)];
    if (especie) {
      conditions.push(eq(schema.animalRescatado.especie, especie));
    }
    if (estado_actual) {
      conditions.push(eq(schema.animalRescatado.estado_actual, estado_actual));
    }

    return this.database.db
      .select()
      .from(schema.animalRescatado)
      .where(and(...conditions))
      .orderBy(desc(schema.animalRescatado.fecha_ingreso));
  }

  async obtenerAnimal(rawId: string, user: AuthenticatedUser) {
    const id = requireUuid(rawId, 'id');

    const [animal] = await this.database.db
      .select()
      .from(schema.animalRescatado)
      .where(
        and(
          eq(schema.animalRescatado.id, id),
          isNull(schema.animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }

    const isPostulante = user.rol === RolUsuario.PostulanteAdoptante;
    const historialQuery = isPostulante
      ? this.database.db
          .select({
            id: schema.historialEstadoAnimal.id,
            animal_id: schema.historialEstadoAnimal.animal_id,
            estado_anterior: schema.historialEstadoAnimal.estado_anterior,
            estado_nuevo: schema.historialEstadoAnimal.estado_nuevo,
            fecha_cambio: schema.historialEstadoAnimal.fecha_cambio,
          })
          .from(schema.historialEstadoAnimal)
          .where(eq(schema.historialEstadoAnimal.animal_id, id))
          .orderBy(asc(schema.historialEstadoAnimal.fecha_cambio))
      : this.database.db
          .select()
          .from(schema.historialEstadoAnimal)
          .where(eq(schema.historialEstadoAnimal.animal_id, id))
          .orderBy(asc(schema.historialEstadoAnimal.fecha_cambio));

    const [fichas, evaluaciones, historial] = await Promise.all([
      this.database.db
        .select()
        .from(schema.fichaIdentificacion)
        .where(eq(schema.fichaIdentificacion.animal_id, id))
        .limit(1),
      this.database.db
        .select()
        .from(schema.evaluacionConductual)
        .where(eq(schema.evaluacionConductual.animal_id, id))
        .orderBy(
          desc(schema.evaluacionConductual.fecha_evaluacion),
          desc(schema.evaluacionConductual.creado_en),
        )
        .limit(1),
      historialQuery,
    ]);

    return {
      ...animal,
      ficha_identificacion: fichas[0] ?? null,
      evaluacion_conductual: evaluaciones[0] ?? null,
      historial_estado_animal: historial,
    };
  }

  async guardarFicha(rawAnimalId: string, rawBody: unknown) {
    const animalId = requireUuid(rawAnimalId, 'id');
    const body = ensureObject(rawBody);

    const color_pelaje = requireString(body, 'color_pelaje', 100);
    const senas_particulares = requireString(body, 'senas_particulares', 4000);
    const peso_ingreso_kg = optionalDecimalInRange(
      body,
      'peso_ingreso_kg',
      0.01,
      999.99,
      2,
    );
    const numero_microchip = optionalString(body, 'numero_microchip', 64);
    const foto_principal_url = requireSafeUrl(body, 'foto_principal_url', 500);
    const observaciones_fisicas = optionalString(
      body,
      'observaciones_fisicas',
      4000,
    );

    const [animal] = await this.database.db
      .select({ id: schema.animalRescatado.id })
      .from(schema.animalRescatado)
      .where(
        and(
          eq(schema.animalRescatado.id, animalId),
          isNull(schema.animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }

    const [ficha] = await this.database.db
      .insert(schema.fichaIdentificacion)
      .values({
        animal_id: animalId,
        color_pelaje,
        senas_particulares,
        peso_ingreso_kg,
        numero_microchip,
        foto_principal_url,
        observaciones_fisicas,
      })
      .onConflictDoUpdate({
        target: schema.fichaIdentificacion.animal_id,
        set: {
          color_pelaje,
          senas_particulares,
          peso_ingreso_kg,
          numero_microchip,
          foto_principal_url,
          observaciones_fisicas,
          actualizado_en: new Date(),
        },
      })
      .returning();

    return ficha;
  }

  async registrarEvaluacionConductual(
    rawAnimalId: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ) {
    const animalId = requireUuid(rawAnimalId, 'id');
    const body = ensureObject(rawBody);

    const nivel_energia = requireIntegerInRange(body, 'nivel_energia', 1, 5);
    const apto_con_perros = requireBoolean(body, 'apto_con_perros');
    const apto_con_gatos = requireBoolean(body, 'apto_con_gatos');
    const apto_con_ninos = requireBoolean(body, 'apto_con_ninos');
    const requiere_patio_cerrado = requireBoolean(
      body,
      'requiere_patio_cerrado',
    );
    const observaciones_conducta = optionalString(
      body,
      'observaciones_conducta',
      4000,
    );

    const [animal] = await this.database.db
      .select({ id: schema.animalRescatado.id })
      .from(schema.animalRescatado)
      .where(
        and(
          eq(schema.animalRescatado.id, animalId),
          isNull(schema.animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }

    const [evaluacion] = await this.database.db
      .insert(schema.evaluacionConductual)
      .values({
        animal_id: animalId,
        nivel_energia,
        apto_con_perros,
        apto_con_gatos,
        apto_con_ninos,
        requiere_patio_cerrado,
        observaciones_conducta,
        evaluador_id: user.id,
      })
      .returning();

    return evaluacion;
  }

  async transicionarEstado(
    rawAnimalId: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ) {
    const animalId = requireUuid(rawAnimalId, 'id');
    const body = ensureObject(rawBody);

    const estadoNuevo = requireEnum(
      body.estado_nuevo,
      EstadoAnimal,
      'estado_nuevo',
    );
    const motivo_cambio = requireString(body, 'motivo_cambio', 2000);
    const versionEsperada = optionalPositiveInteger(body, 'version_esperada');

    return this.database.db.transaction(async (tx) => {
      const [animal] = await tx
        .select()
        .from(schema.animalRescatado)
        .where(
          and(
            eq(schema.animalRescatado.id, animalId),
            isNull(schema.animalRescatado.eliminado_en),
          ),
        )
        .limit(1);

      if (!animal) {
        throw new NotFoundException('Animal no encontrado.');
      }

      if (versionEsperada !== undefined && animal.version !== versionEsperada) {
        throw new ConcurrencyConflictError(
          'La versión del animal no coincide con la versión actual en base de datos.',
        );
      }

      const [
        fichaRows,
        evaluacionRows,
        altaRows,
        solicitudesAprobadasRows,
        contratoRows,
        hitosCumplidosRows,
        alertasAbiertasRows,
        revocatoriaRows,
      ] = await Promise.all([
        tx
          .select({ id: schema.fichaIdentificacion.id })
          .from(schema.fichaIdentificacion)
          .where(eq(schema.fichaIdentificacion.animal_id, animalId))
          .limit(1),
        tx
          .select({ id: schema.evaluacionConductual.id })
          .from(schema.evaluacionConductual)
          .where(eq(schema.evaluacionConductual.animal_id, animalId))
          .limit(1),
        tx
          .select({ id: schema.altaMedicaAdopcion.id })
          .from(schema.altaMedicaAdopcion)
          .where(
            and(
              eq(schema.altaMedicaAdopcion.animal_id, animalId),
              eq(schema.altaMedicaAdopcion.vigente, true),
            ),
          )
          .limit(1),
        tx
          .select({ total: sql<number>`count(*)::int` })
          .from(schema.solicitudAdopcion)
          .where(
            and(
              eq(schema.solicitudAdopcion.animal_id, animalId),
              eq(
                schema.solicitudAdopcion.estado_solicitud,
                EstadoSolicitudAdopcion.Aprobada,
              ),
            ),
          ),
        tx
          .select({ id: schema.contratoAdopcionResponsable.id })
          .from(schema.contratoAdopcionResponsable)
          .innerJoin(
            schema.solicitudAdopcion,
            eq(
              schema.contratoAdopcionResponsable.solicitud_id,
              schema.solicitudAdopcion.id,
            ),
          )
          .where(
            and(
              eq(schema.solicitudAdopcion.animal_id, animalId),
              isNull(schema.contratoAdopcionResponsable.eliminado_en),
              ne(
                schema.contratoAdopcionResponsable.estado_contrato,
                EstadoContratoAdopcion.Revocado,
              ),
            ),
          )
          .limit(1),
        tx
          .select({ total: sql<number>`count(*)::int` })
          .from(schema.calendarioSeguimiento)
          .innerJoin(
            schema.contratoAdopcionResponsable,
            eq(
              schema.calendarioSeguimiento.contrato_id,
              schema.contratoAdopcionResponsable.id,
            ),
          )
          .innerJoin(
            schema.solicitudAdopcion,
            eq(
              schema.contratoAdopcionResponsable.solicitud_id,
              schema.solicitudAdopcion.id,
            ),
          )
          .where(
            and(
              eq(schema.solicitudAdopcion.animal_id, animalId),
              isNull(schema.contratoAdopcionResponsable.eliminado_en),
              ne(
                schema.contratoAdopcionResponsable.estado_contrato,
                EstadoContratoAdopcion.Revocado,
              ),
              eq(
                schema.calendarioSeguimiento.estado_hito,
                EstadoHitoSeguimiento.Cumplido,
              ),
            ),
          ),
        tx
          .select({ total: sql<number>`count(*)::int` })
          .from(schema.alertaRiesgoBienestar)
          .innerJoin(
            schema.contratoAdopcionResponsable,
            eq(
              schema.alertaRiesgoBienestar.contrato_id,
              schema.contratoAdopcionResponsable.id,
            ),
          )
          .innerJoin(
            schema.solicitudAdopcion,
            eq(
              schema.contratoAdopcionResponsable.solicitud_id,
              schema.solicitudAdopcion.id,
            ),
          )
          .where(
            and(
              eq(schema.solicitudAdopcion.animal_id, animalId),
              isNull(schema.contratoAdopcionResponsable.eliminado_en),
              ne(
                schema.contratoAdopcionResponsable.estado_contrato,
                EstadoContratoAdopcion.Revocado,
              ),
              eq(
                schema.alertaRiesgoBienestar.estado_alerta,
                EstadoAlertaBienestar.Abierta,
              ),
            ),
          ),
        tx
          .select({ id: schema.expedienteRevocatoriaRescate.id })
          .from(schema.expedienteRevocatoriaRescate)
          .innerJoin(
            schema.contratoAdopcionResponsable,
            eq(
              schema.expedienteRevocatoriaRescate.contrato_id,
              schema.contratoAdopcionResponsable.id,
            ),
          )
          .innerJoin(
            schema.solicitudAdopcion,
            eq(
              schema.contratoAdopcionResponsable.solicitud_id,
              schema.solicitudAdopcion.id,
            ),
          )
          .where(
            and(
              eq(schema.solicitudAdopcion.animal_id, animalId),
              eq(
                schema.expedienteRevocatoriaRescate.estado_expediente,
                EstadoExpedienteRevocatoria.Ejecutada,
              ),
            ),
          )
          .limit(1),
      ]);

      this.animalTransitionContext.assertTransition(estadoNuevo, {
        estado_actual: animal.estado_actual,
        tiene_ficha_identificacion: fichaRows.length > 0,
        tiene_evaluacion_conductual: evaluacionRows.length > 0,
        tiene_alta_medica_vigente: altaRows.length > 0,
        solicitudes_aprobadas_count: Number(
          solicitudesAprobadasRows[0]?.total ?? 0,
        ),
        tiene_contrato_firmado: contratoRows.length > 0,
        hitos_cumplidos_count: Number(hitosCumplidosRows[0]?.total ?? 0),
        alertas_abiertas_count: Number(alertasAbiertasRows[0]?.total ?? 0),
        tiene_revocatoria_ejecutada: revocatoriaRows.length > 0,
      });

      const versionBase = versionEsperada ?? animal.version;
      const [updated] = await tx
        .update(schema.animalRescatado)
        .set({
          estado_actual: estadoNuevo,
          version: sql`${schema.animalRescatado.version} + 1`,
          actualizado_en: new Date(),
        })
        .where(
          and(
            eq(schema.animalRescatado.id, animalId),
            eq(schema.animalRescatado.version, versionBase),
            isNull(schema.animalRescatado.eliminado_en),
          ),
        )
        .returning();

      if (!updated) {
        throw new ConcurrencyConflictError(
          'El animal fue actualizado concurrentemente por otra operación.',
        );
      }

      const [historial] = await tx
        .insert(schema.historialEstadoAnimal)
        .values({
          animal_id: animalId,
          estado_anterior: animal.estado_actual,
          estado_nuevo: estadoNuevo,
          motivo_cambio,
          usuario_responsable_id: user.id,
        })
        .returning();

      return { animal: updated, historial };
    });
  }
}
