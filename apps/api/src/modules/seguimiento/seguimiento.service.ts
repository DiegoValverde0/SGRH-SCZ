import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  AlertaBienestarContext,
  CalificacionGeneralVisita,
  CausalRevocatoria,
  ConcurrencyConflictError,
  CondicionFisicaPostAdopcion,
  DomainValidationError,
  EstadoAlertaBienestar,
  EstadoAnimal,
  EstadoContratoAdopcion,
  EstadoEntornoPostAdopcion,
  EstadoExpedienteRevocatoria,
  EstadoHitoSeguimiento,
  EstadoProcedimientoEsterilizacion,
  ForbiddenRoleError,
  InvalidStateTransitionError,
  OrigenAlertaBienestar,
  RolUsuario,
  SeveridadAlerta,
  assertTransicionAlertaBienestar,
  assertTransicionAnimal,
} from '@sgrh/domain';
import {
  ensureObject,
  optionalDate,
  optionalDateOnly,
  optionalEnum,
  optionalSafeUrl,
  optionalString,
  requireBoolean,
  requireEnum,
  requireString,
  requireUuid,
} from '../../common/pipes/validation.helpers';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateUniqueCorrelativo } from '../../common/utils/code-generator.util';
import { DatabaseService } from '../../database/database.service';
import {
  alertaRiesgoBienestar,
  altaMedicaAdopcion,
  animalRescatado,
  calendarioSeguimiento,
  contratoAdopcionResponsable,
  expedienteRevocatoriaRescate,
  historialEstadoAnimal,
  postulanteAdoptante,
  registroEsterilizacion,
  reporteVisitaPostAdopcion,
  solicitudAdopcion,
} from '../../db/schema';
import { ALERTA_BIENESTAR_CONTEXT } from '../strategies/strategy-tokens';

function normalizarFechaReferencia(rawBody: unknown): string {
  if (rawBody === undefined || rawBody === null) {
    return new Date().toISOString().slice(0, 10);
  }
  const body = ensureObject(rawBody);
  const valor = body.fecha_referencia;
  if (valor === undefined || valor === null || valor === '') {
    return new Date().toISOString().slice(0, 10);
  }
  if (typeof valor === 'string' && valor.includes('T')) {
    return (
      optionalDate(body, 'fecha_referencia')?.toISOString().slice(0, 10) ??
      new Date().toISOString().slice(0, 10)
    );
  }
  return (
    optionalDateOnly(body, 'fecha_referencia') ??
    new Date().toISOString().slice(0, 10)
  );
}

const MS_PER_DAY = 86_400_000;

export interface AlertaListadoDTO {
  readonly id: string;
  readonly contrato_id: string;
  readonly numero_contrato: string;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly reporte_visita_id: string | null;
  readonly fecha_generacion: Date;
  readonly origen_alerta: OrigenAlertaBienestar;
  readonly severidad: SeveridadAlerta;
  readonly descripcion_riesgo: string;
  readonly estado_alerta: EstadoAlertaBienestar;
  readonly resolucion_tomada: string | null;
}

export interface RevocatoriaListadoDTO {
  readonly id: string;
  readonly contrato_id: string;
  readonly numero_contrato: string;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly alerta_origen_id: string;
  readonly codigo_expediente: string;
  readonly fecha_apertura: Date;
  readonly causal_revocatoria: CausalRevocatoria;
  readonly fecha_ejecucion_recuperacion: Date | null;
  readonly estado_expediente: EstadoExpedienteRevocatoria;
  readonly acta_recuperacion_url: string | null;
  readonly creado_en: Date;
  readonly actualizado_en: Date;
}

@Injectable()
export class SeguimientoService {
  constructor(
    private readonly database: DatabaseService,
    @Inject(ALERTA_BIENESTAR_CONTEXT)
    private readonly alertaBienestarContext: AlertaBienestarContext,
  ) {}

  async obtenerSeguimientoContrato(
    contratoIdParam: string,
    user: AuthenticatedUser,
  ): Promise<{
    contrato: typeof contratoAdopcionResponsable.$inferSelect;
    animal: {
      id: string;
      codigo_unico_animal: string;
      nombre_temporal: string;
      estado_actual: EstadoAnimal;
    };
    hitos: Array<typeof calendarioSeguimiento.$inferSelect>;
    reportes: Array<typeof reporteVisitaPostAdopcion.$inferSelect>;
    alertas: Array<typeof alertaRiesgoBienestar.$inferSelect>;
  }> {
    const contratoId = requireUuid(contratoIdParam, 'contratoId');

    const [row] = await this.database.db
      .select({
        contrato: contratoAdopcionResponsable,
        postulante_usuario_id: postulanteAdoptante.usuario_id,
        animal: {
          id: animalRescatado.id,
          codigo_unico_animal: animalRescatado.codigo_unico_animal,
          nombre_temporal: animalRescatado.nombre_temporal,
          estado_actual: animalRescatado.estado_actual,
        },
      })
      .from(contratoAdopcionResponsable)
      .innerJoin(
        solicitudAdopcion,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .innerJoin(
        postulanteAdoptante,
        eq(solicitudAdopcion.postulante_id, postulanteAdoptante.id),
      )
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .where(
        and(
          eq(contratoAdopcionResponsable.id, contratoId),
          isNull(contratoAdopcionResponsable.eliminado_en),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException('Contrato de adopción no encontrado.');
    }

    if (
      user.rol === RolUsuario.PostulanteAdoptante &&
      row.postulante_usuario_id !== user.id
    ) {
      throw new ForbiddenRoleError(
        'Solo puede consultar el seguimiento de sus propios contratos de adopción.',
      );
    }

    const hitos = await this.database.db
      .select()
      .from(calendarioSeguimiento)
      .where(eq(calendarioSeguimiento.contrato_id, contratoId))
      .orderBy(asc(calendarioSeguimiento.numero_hito));

    const hitoIds = hitos.map((hito) => hito.id);
    const reportes =
      hitoIds.length > 0
        ? await this.database.db
            .select()
            .from(reporteVisitaPostAdopcion)
            .where(
              inArray(
                reporteVisitaPostAdopcion.calendario_seguimiento_id,
                hitoIds,
              ),
            )
            .orderBy(asc(reporteVisitaPostAdopcion.fecha_ejecucion))
        : [];

    const alertas = await this.database.db
      .select()
      .from(alertaRiesgoBienestar)
      .where(eq(alertaRiesgoBienestar.contrato_id, contratoId))
      .orderBy(desc(alertaRiesgoBienestar.fecha_generacion));

    return {
      contrato: row.contrato,
      animal: row.animal,
      hitos,
      reportes,
      alertas,
    };
  }

  async registrarReporteHito(
    hitoIdParam: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ): Promise<{
    hito: typeof calendarioSeguimiento.$inferSelect;
    reporte: typeof reporteVisitaPostAdopcion.$inferSelect;
    alerta: typeof alertaRiesgoBienestar.$inferSelect | null;
    contrato_cerrado: boolean;
    contrato_estado: EstadoContratoAdopcion;
    animal_estado: EstadoAnimal;
  }> {
    const hitoId = requireUuid(hitoIdParam, 'hitoId');
    const body = ensureObject(rawBody);

    const fechaEjecucion = optionalDate(body, 'fecha_ejecucion') ?? new Date();
    const condicionFisica = requireEnum(
      body.condicion_fisica,
      CondicionFisicaPostAdopcion,
      'condicion_fisica',
    );
    const estadoEntorno = requireEnum(
      body.estado_entorno,
      EstadoEntornoPostAdopcion,
      'estado_entorno',
    );
    const carnetVacunasAlDia = requireBoolean(body, 'carnet_vacunas_al_dia');
    const calificacionGeneral = requireEnum(
      body.calificacion_general,
      CalificacionGeneralVisita,
      'calificacion_general',
    );
    const observaciones = requireString(body, 'observaciones', 2000);
    const evidenciaUrl = optionalSafeUrl(body, 'evidencia_url', 500);

    const [row] = await this.database.db
      .select({
        hito: calendarioSeguimiento,
        contrato: contratoAdopcionResponsable,
        postulante_usuario_id: postulanteAdoptante.usuario_id,
        animal: {
          id: animalRescatado.id,
          estado_actual: animalRescatado.estado_actual,
          version: animalRescatado.version,
          eliminado_en: animalRescatado.eliminado_en,
        },
      })
      .from(calendarioSeguimiento)
      .innerJoin(
        contratoAdopcionResponsable,
        eq(calendarioSeguimiento.contrato_id, contratoAdopcionResponsable.id),
      )
      .innerJoin(
        solicitudAdopcion,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .innerJoin(
        postulanteAdoptante,
        eq(solicitudAdopcion.postulante_id, postulanteAdoptante.id),
      )
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .where(
        and(
          eq(calendarioSeguimiento.id, hitoId),
          isNull(contratoAdopcionResponsable.eliminado_en),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException('Hito de seguimiento no encontrado.');
    }

    if (
      user.rol === RolUsuario.PostulanteAdoptante &&
      row.postulante_usuario_id !== user.id
    ) {
      throw new ForbiddenRoleError(
        'Solo puede cargar evidencia en los hitos de sus propios contratos de adopción.',
      );
    }

    if (row.contrato.estado_contrato !== EstadoContratoAdopcion.Vigente) {
      throw new DomainValidationError(
        `Solo se pueden registrar reportes en contratos en estado ${EstadoContratoAdopcion.Vigente} (actual: ${row.contrato.estado_contrato}).`,
      );
    }

    const nuevoEstadoHito =
      calificacionGeneral === CalificacionGeneralVisita.Critico
        ? EstadoHitoSeguimiento.Incumplido
        : EstadoHitoSeguimiento.Cumplido;

    const decisionAlerta = this.alertaBienestarContext
      .resolve(OrigenAlertaBienestar.CalificacionDeficiente)
      .evaluar({
        origen_alerta: OrigenAlertaBienestar.CalificacionDeficiente,
        calificacion_general: calificacionGeneral,
      });

    return this.database.db.transaction(async (tx) => {
      const [reporte] = await tx
        .insert(reporteVisitaPostAdopcion)
        .values({
          calendario_seguimiento_id: hitoId,
          evaluador_usuario_id: user.id,
          fecha_ejecucion: fechaEjecucion,
          condicion_fisica: condicionFisica,
          estado_entorno: estadoEntorno,
          carnet_vacunas_al_dia: carnetVacunasAlDia,
          calificacion_general: calificacionGeneral,
          observaciones,
          evidencia_url: evidenciaUrl,
        })
        .returning();

      const [hitoActualizado] = await tx
        .update(calendarioSeguimiento)
        .set({ estado_hito: nuevoEstadoHito })
        .where(eq(calendarioSeguimiento.id, hitoId))
        .returning();

      let alertaGenerada: typeof alertaRiesgoBienestar.$inferSelect | null = null;
      if (
        decisionAlerta.generar_alerta &&
        decisionAlerta.severidad &&
        decisionAlerta.descripcion_riesgo
      ) {
        const [alerta] = await tx
          .insert(alertaRiesgoBienestar)
          .values({
            contrato_id: row.contrato.id,
            reporte_visita_id: reporte.id,
            origen_alerta: OrigenAlertaBienestar.CalificacionDeficiente,
            severidad: decisionAlerta.severidad,
            descripcion_riesgo: decisionAlerta.descripcion_riesgo,
            estado_alerta: EstadoAlertaBienestar.Abierta,
          })
          .returning();
        alertaGenerada = alerta;
      }

      const [alertasNoResueltas] = await tx
        .select({ total: count() })
        .from(alertaRiesgoBienestar)
        .where(
          and(
            eq(alertaRiesgoBienestar.contrato_id, row.contrato.id),
            ne(
              alertaRiesgoBienestar.estado_alerta,
              EstadoAlertaBienestar.Resuelta,
            ),
          ),
        );

      const [hitosCumplidos] = await tx
        .select({ total: count() })
        .from(calendarioSeguimiento)
        .where(
          and(
            eq(calendarioSeguimiento.contrato_id, row.contrato.id),
            eq(
              calendarioSeguimiento.estado_hito,
              EstadoHitoSeguimiento.Cumplido,
            ),
          ),
        );

      let contratoCerrado = false;
      let estadoContratoFinal: EstadoContratoAdopcion =
        row.contrato.estado_contrato;
      let estadoAnimalFinal: EstadoAnimal = row.animal.estado_actual;

      if (
        Number(alertasNoResueltas?.total ?? 0) === 0 &&
        Number(hitosCumplidos?.total ?? 0) === 3 &&
        row.animal.estado_actual === EstadoAnimal.Adoptado
      ) {
        await tx
          .update(contratoAdopcionResponsable)
          .set({ estado_contrato: EstadoContratoAdopcion.FinalizadoExitoso })
          .where(eq(contratoAdopcionResponsable.id, row.contrato.id));

        const [animalCerrado] = await tx
          .update(animalRescatado)
          .set({
            estado_actual: EstadoAnimal.CerradoExitoso,
            version: sql`${animalRescatado.version} + 1`,
          })
          .where(
            and(
              eq(animalRescatado.id, row.animal.id),
              eq(animalRescatado.estado_actual, EstadoAnimal.Adoptado),
              eq(animalRescatado.version, row.animal.version),
              isNull(animalRescatado.eliminado_en),
            ),
          )
          .returning({ estado_actual: animalRescatado.estado_actual });

        if (!animalCerrado) {
          throw new ConcurrencyConflictError(
            'El animal fue modificado concurrentemente al cerrar la adopción.',
          );
        }

        // Tabla append-only: solo INSERT.
        await tx.insert(historialEstadoAnimal).values({
          animal_id: row.animal.id,
          estado_anterior: EstadoAnimal.Adoptado,
          estado_nuevo: EstadoAnimal.CerradoExitoso,
          motivo_cambio: `Cierre exitoso del contrato ${row.contrato.numero_contrato} tras cumplir los 3 hitos sin alertas abiertas.`,
          usuario_responsable_id: user.id,
        });

        contratoCerrado = true;
        estadoContratoFinal = EstadoContratoAdopcion.FinalizadoExitoso;
        estadoAnimalFinal = animalCerrado.estado_actual;
      }

      return {
        hito: hitoActualizado,
        reporte,
        alerta: alertaGenerada,
        contrato_cerrado: contratoCerrado,
        contrato_estado: estadoContratoFinal,
        animal_estado: estadoAnimalFinal,
      };
    });
  }

  async verificarAtrasosHitos(rawBody?: unknown): Promise<{
    fecha_referencia: string;
    hitos_marcados_atrasados: number;
    alertas_creadas_count: number;
    alertas_creadas: Array<typeof alertaRiesgoBienestar.$inferSelect>;
  }> {
    const fechaReferencia = normalizarFechaReferencia(rawBody);
    const fechaReferenciaMs = Date.parse(`${fechaReferencia}T00:00:00.000Z`);

    const hitosVencidos = await this.database.db
      .select({
        id: calendarioSeguimiento.id,
        contrato_id: calendarioSeguimiento.contrato_id,
        numero_hito: calendarioSeguimiento.numero_hito,
        fecha_programada: calendarioSeguimiento.fecha_programada,
        fecha_limite_tolerancia: calendarioSeguimiento.fecha_limite_tolerancia,
      })
      .from(calendarioSeguimiento)
      .innerJoin(
        contratoAdopcionResponsable,
        eq(calendarioSeguimiento.contrato_id, contratoAdopcionResponsable.id),
      )
      .where(
        and(
          eq(calendarioSeguimiento.estado_hito, EstadoHitoSeguimiento.Pendiente),
          lt(calendarioSeguimiento.fecha_limite_tolerancia, fechaReferencia),
          eq(
            contratoAdopcionResponsable.estado_contrato,
            EstadoContratoAdopcion.Vigente,
          ),
          isNull(contratoAdopcionResponsable.eliminado_en),
        ),
      );

    const strategy = this.alertaBienestarContext.resolve(
      OrigenAlertaBienestar.AtrasoHito,
    );

    const alertasCreadas: Array<typeof alertaRiesgoBienestar.$inferSelect> = [];
    let hitosMarcadosAtrasados = 0;

    await this.database.db.transaction(async (tx) => {
      for (const hito of hitosVencidos) {
        const fechaProgramadaMs = Date.parse(
          `${hito.fecha_programada}T00:00:00.000Z`,
        );
        const diasAtraso = Math.max(
          0,
          Math.floor((fechaReferenciaMs - fechaProgramadaMs) / MS_PER_DAY),
        );

        const decision = strategy.evaluar({
          origen_alerta: OrigenAlertaBienestar.AtrasoHito,
          dias_atraso: diasAtraso,
        });

        await tx
          .update(calendarioSeguimiento)
          .set({ estado_hito: EstadoHitoSeguimiento.Atrasado })
          .where(eq(calendarioSeguimiento.id, hito.id));
        hitosMarcadosAtrasados += 1;

        if (
          decision.generar_alerta &&
          decision.severidad &&
          decision.descripcion_riesgo
        ) {
          const [alertaExistente] = await tx
            .select({ id: alertaRiesgoBienestar.id })
            .from(alertaRiesgoBienestar)
            .where(
              and(
                eq(alertaRiesgoBienestar.contrato_id, hito.contrato_id),
                eq(
                  alertaRiesgoBienestar.origen_alerta,
                  OrigenAlertaBienestar.AtrasoHito,
                ),
                inArray(alertaRiesgoBienestar.estado_alerta, [
                  EstadoAlertaBienestar.Abierta,
                  EstadoAlertaBienestar.EnInvestigacion,
                  EstadoAlertaBienestar.EscaladaRevocatoria,
                ]),
              ),
            )
            .limit(1);

          if (!alertaExistente) {
            const [nuevaAlerta] = await tx
              .insert(alertaRiesgoBienestar)
              .values({
                contrato_id: hito.contrato_id,
                origen_alerta: OrigenAlertaBienestar.AtrasoHito,
                severidad: decision.severidad,
                descripcion_riesgo: decision.descripcion_riesgo,
                estado_alerta: EstadoAlertaBienestar.Abierta,
              })
              .returning();
            alertasCreadas.push(nuevaAlerta);
          }
        }
      }
    });

    return {
      fecha_referencia: fechaReferencia,
      hitos_marcados_atrasados: hitosMarcadosAtrasados,
      alertas_creadas_count: alertasCreadas.length,
      alertas_creadas: alertasCreadas,
    };
  }

  async listarAlertas(
    query: Record<string, unknown>,
  ): Promise<AlertaListadoDTO[]> {
    const conditions: SQL[] = [];

    const estadoAlerta = optionalEnum(
      query.estado_alerta,
      EstadoAlertaBienestar,
      'estado_alerta',
    );
    if (estadoAlerta) {
      conditions.push(eq(alertaRiesgoBienestar.estado_alerta, estadoAlerta));
    }

    const severidad = optionalEnum(
      query.severidad,
      SeveridadAlerta,
      'severidad',
    );
    if (severidad) {
      conditions.push(eq(alertaRiesgoBienestar.severidad, severidad));
    }

    if (query.contrato_id !== undefined && query.contrato_id !== '') {
      conditions.push(
        eq(
          alertaRiesgoBienestar.contrato_id,
          requireUuid(query.contrato_id, 'contrato_id'),
        ),
      );
    }

    return this.database.db
      .select({
        id: alertaRiesgoBienestar.id,
        contrato_id: alertaRiesgoBienestar.contrato_id,
        numero_contrato: contratoAdopcionResponsable.numero_contrato,
        estado_contrato: contratoAdopcionResponsable.estado_contrato,
        animal_id: animalRescatado.id,
        codigo_unico_animal: animalRescatado.codigo_unico_animal,
        nombre_temporal: animalRescatado.nombre_temporal,
        reporte_visita_id: alertaRiesgoBienestar.reporte_visita_id,
        fecha_generacion: alertaRiesgoBienestar.fecha_generacion,
        origen_alerta: alertaRiesgoBienestar.origen_alerta,
        severidad: alertaRiesgoBienestar.severidad,
        descripcion_riesgo: alertaRiesgoBienestar.descripcion_riesgo,
        estado_alerta: alertaRiesgoBienestar.estado_alerta,
        resolucion_tomada: alertaRiesgoBienestar.resolucion_tomada,
      })
      .from(alertaRiesgoBienestar)
      .innerJoin(
        contratoAdopcionResponsable,
        eq(alertaRiesgoBienestar.contrato_id, contratoAdopcionResponsable.id),
      )
      .innerJoin(
        solicitudAdopcion,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(alertaRiesgoBienestar.fecha_generacion));
  }

  async crearAlertaDenunciaExterna(rawBody: unknown): Promise<{
    alerta: typeof alertaRiesgoBienestar.$inferSelect;
    habilitar_revocatoria: boolean;
  }> {
    const body = ensureObject(rawBody);
    const contratoId = requireUuid(body.contrato_id, 'contrato_id');
    const descripcionExterna = requireString(body, 'descripcion_externa', 2000);

    const [contrato] = await this.database.db
      .select({
        id: contratoAdopcionResponsable.id,
        estado_contrato: contratoAdopcionResponsable.estado_contrato,
      })
      .from(contratoAdopcionResponsable)
      .where(
        and(
          eq(contratoAdopcionResponsable.id, contratoId),
          isNull(contratoAdopcionResponsable.eliminado_en),
        ),
      )
      .limit(1);

    if (!contrato) {
      throw new NotFoundException('Contrato de adopción no encontrado.');
    }

    if (contrato.estado_contrato !== EstadoContratoAdopcion.Vigente) {
      throw new DomainValidationError(
        `Solo se pueden registrar alertas por denuncia externa sobre contratos en estado ${EstadoContratoAdopcion.Vigente} (actual: ${contrato.estado_contrato}).`,
      );
    }

    const decision = this.alertaBienestarContext
      .resolve(OrigenAlertaBienestar.DenunciaExterna)
      .evaluar({
        origen_alerta: OrigenAlertaBienestar.DenunciaExterna,
        descripcion_externa: descripcionExterna,
      });

    if (
      !decision.generar_alerta ||
      !decision.severidad ||
      !decision.descripcion_riesgo
    ) {
      throw new DomainValidationError(
        'No fue posible generar la alerta de bienestar por denuncia externa.',
      );
    }

    const [alerta] = await this.database.db
      .insert(alertaRiesgoBienestar)
      .values({
        contrato_id: contrato.id,
        origen_alerta: OrigenAlertaBienestar.DenunciaExterna,
        severidad: decision.severidad,
        descripcion_riesgo: decision.descripcion_riesgo,
        estado_alerta: EstadoAlertaBienestar.Abierta,
      })
      .returning();

    return {
      alerta,
      habilitar_revocatoria: decision.habilitar_revocatoria,
    };
  }

  async resolverAlerta(
    alertaIdParam: string,
    rawBody: unknown,
  ): Promise<typeof alertaRiesgoBienestar.$inferSelect> {
    const alertaId = requireUuid(alertaIdParam, 'id');
    const body = ensureObject(rawBody);
    const nuevoEstado = requireEnum(
      body.estado_alerta,
      EstadoAlertaBienestar,
      'estado_alerta',
    );
    const resolucionTomada = optionalString(body, 'resolucion_tomada', 2000);

    const [alertaActual] = await this.database.db
      .select()
      .from(alertaRiesgoBienestar)
      .where(eq(alertaRiesgoBienestar.id, alertaId))
      .limit(1);

    if (!alertaActual) {
      throw new NotFoundException('Alerta de bienestar no encontrada.');
    }

    assertTransicionAlertaBienestar(alertaActual.estado_alerta, nuevoEstado);

    if (nuevoEstado === EstadoAlertaBienestar.Resuelta && !resolucionTomada) {
      throw new DomainValidationError(
        "El campo 'resolucion_tomada' es obligatorio cuando estado_alerta es Resuelta.",
      );
    }

    const [alertaActualizada] = await this.database.db
      .update(alertaRiesgoBienestar)
      .set({
        estado_alerta: nuevoEstado,
        resolucion_tomada: resolucionTomada ?? alertaActual.resolucion_tomada,
      })
      .where(
        and(
          eq(alertaRiesgoBienestar.id, alertaId),
          eq(alertaRiesgoBienestar.estado_alerta, alertaActual.estado_alerta),
        ),
      )
      .returning();

    if (!alertaActualizada) {
      throw new ConcurrencyConflictError(
        'La alerta de bienestar cambió de estado concurrentemente.',
      );
    }

    return alertaActualizada;
  }

  async verificarEsterilizaciones(rawBody?: unknown): Promise<{
    fecha_referencia: string;
    compromisos_vencidos: number;
    alertas_creadas_count: number;
    alertas_creadas: Array<typeof alertaRiesgoBienestar.$inferSelect>;
  }> {
    const fechaReferencia = normalizarFechaReferencia(rawBody);

    const compromisosVencidos = await this.database.db
      .select({
        contrato_id: contratoAdopcionResponsable.id,
        fecha_compromiso_diferido:
          registroEsterilizacion.fecha_compromiso_diferido,
      })
      .from(registroEsterilizacion)
      .innerJoin(
        animalRescatado,
        eq(registroEsterilizacion.animal_id, animalRescatado.id),
      )
      .innerJoin(
        solicitudAdopcion,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .innerJoin(
        contratoAdopcionResponsable,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .where(
        and(
          inArray(registroEsterilizacion.estado_procedimiento, [
            EstadoProcedimientoEsterilizacion.ExentoPorEdad,
            EstadoProcedimientoEsterilizacion.ExentoPorSalud,
          ]),
          isNotNull(registroEsterilizacion.fecha_compromiso_diferido),
          lt(registroEsterilizacion.fecha_compromiso_diferido, fechaReferencia),
          eq(
            contratoAdopcionResponsable.estado_contrato,
            EstadoContratoAdopcion.Vigente,
          ),
          isNull(contratoAdopcionResponsable.eliminado_en),
          isNull(animalRescatado.eliminado_en),
        ),
      );

    const strategy = this.alertaBienestarContext.resolve(
      OrigenAlertaBienestar.IncumplimientoEsterilizacion,
    );

    const alertasCreadas: Array<typeof alertaRiesgoBienestar.$inferSelect> = [];

    await this.database.db.transaction(async (tx) => {
      for (const registro of compromisosVencidos) {
        const [alertaExistente] = await tx
          .select({ id: alertaRiesgoBienestar.id })
          .from(alertaRiesgoBienestar)
          .where(
            and(
              eq(alertaRiesgoBienestar.contrato_id, registro.contrato_id),
              eq(
                alertaRiesgoBienestar.origen_alerta,
                OrigenAlertaBienestar.IncumplimientoEsterilizacion,
              ),
              inArray(alertaRiesgoBienestar.estado_alerta, [
                EstadoAlertaBienestar.Abierta,
                EstadoAlertaBienestar.EnInvestigacion,
                EstadoAlertaBienestar.EscaladaRevocatoria,
              ]),
            ),
          )
          .limit(1);

        if (alertaExistente) {
          continue;
        }

        const decision = strategy.evaluar({
          origen_alerta: OrigenAlertaBienestar.IncumplimientoEsterilizacion,
          fecha_compromiso_vencida: registro.fecha_compromiso_diferido,
        });

        if (
          decision.generar_alerta &&
          decision.severidad &&
          decision.descripcion_riesgo
        ) {
          const [nuevaAlerta] = await tx
            .insert(alertaRiesgoBienestar)
            .values({
              contrato_id: registro.contrato_id,
              origen_alerta: OrigenAlertaBienestar.IncumplimientoEsterilizacion,
              severidad: decision.severidad,
              descripcion_riesgo: decision.descripcion_riesgo,
              estado_alerta: EstadoAlertaBienestar.Abierta,
            })
            .returning();
          alertasCreadas.push(nuevaAlerta);
        }
      }
    });

    return {
      fecha_referencia: fechaReferencia,
      compromisos_vencidos: compromisosVencidos.length,
      alertas_creadas_count: alertasCreadas.length,
      alertas_creadas: alertasCreadas,
    };
  }

  async listarRevocatorias(
    query: Record<string, unknown>,
  ): Promise<RevocatoriaListadoDTO[]> {
    const conditions: SQL[] = [isNull(contratoAdopcionResponsable.eliminado_en)];

    const estadoExpediente = optionalEnum(
      query.estado_expediente,
      EstadoExpedienteRevocatoria,
      'estado_expediente',
    );
    if (estadoExpediente) {
      conditions.push(
        eq(expedienteRevocatoriaRescate.estado_expediente, estadoExpediente),
      );
    }

    const causalRevocatoria = optionalEnum(
      query.causal_revocatoria,
      CausalRevocatoria,
      'causal_revocatoria',
    );
    if (causalRevocatoria) {
      conditions.push(
        eq(expedienteRevocatoriaRescate.causal_revocatoria, causalRevocatoria),
      );
    }

    if (query.contrato_id !== undefined && query.contrato_id !== '') {
      conditions.push(
        eq(
          expedienteRevocatoriaRescate.contrato_id,
          requireUuid(query.contrato_id, 'contrato_id'),
        ),
      );
    }

    return this.database.db
      .select({
        id: expedienteRevocatoriaRescate.id,
        contrato_id: expedienteRevocatoriaRescate.contrato_id,
        numero_contrato: contratoAdopcionResponsable.numero_contrato,
        estado_contrato: contratoAdopcionResponsable.estado_contrato,
        animal_id: animalRescatado.id,
        codigo_unico_animal: animalRescatado.codigo_unico_animal,
        nombre_temporal: animalRescatado.nombre_temporal,
        alerta_origen_id: expedienteRevocatoriaRescate.alerta_origen_id,
        codigo_expediente: expedienteRevocatoriaRescate.codigo_expediente,
        fecha_apertura: expedienteRevocatoriaRescate.fecha_apertura,
        causal_revocatoria: expedienteRevocatoriaRescate.causal_revocatoria,
        fecha_ejecucion_recuperacion:
          expedienteRevocatoriaRescate.fecha_ejecucion_recuperacion,
        estado_expediente: expedienteRevocatoriaRescate.estado_expediente,
        acta_recuperacion_url:
          expedienteRevocatoriaRescate.acta_recuperacion_url,
        creado_en: expedienteRevocatoriaRescate.creado_en,
        actualizado_en: expedienteRevocatoriaRescate.actualizado_en,
      })
      .from(expedienteRevocatoriaRescate)
      .innerJoin(
        contratoAdopcionResponsable,
        eq(
          expedienteRevocatoriaRescate.contrato_id,
          contratoAdopcionResponsable.id,
        ),
      )
      .innerJoin(
        solicitudAdopcion,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .where(and(...conditions))
      .orderBy(
        desc(expedienteRevocatoriaRescate.fecha_apertura),
        desc(expedienteRevocatoriaRescate.creado_en),
      );
  }

  async abrirRevocatoria(rawBody: unknown): Promise<{
    expediente: typeof expedienteRevocatoriaRescate.$inferSelect;
    alerta: typeof alertaRiesgoBienestar.$inferSelect;
  }> {
    const body = ensureObject(rawBody);
    const contratoId = requireUuid(body.contrato_id, 'contrato_id');
    const alertaOrigenId = requireUuid(
      body.alerta_origen_id,
      'alerta_origen_id',
    );
    const causalRevocatoria = requireEnum(
      body.causal_revocatoria,
      CausalRevocatoria,
      'causal_revocatoria',
    );

    const [contrato] = await this.database.db
      .select()
      .from(contratoAdopcionResponsable)
      .where(
        and(
          eq(contratoAdopcionResponsable.id, contratoId),
          isNull(contratoAdopcionResponsable.eliminado_en),
        ),
      )
      .limit(1);

    if (!contrato) {
      throw new NotFoundException('Contrato de adopción no encontrado.');
    }

    if (contrato.estado_contrato !== EstadoContratoAdopcion.Vigente) {
      throw new DomainValidationError(
        `Solo se puede abrir un expediente de revocatoria sobre un contrato ${EstadoContratoAdopcion.Vigente} (actual: ${contrato.estado_contrato}).`,
      );
    }

    const [alerta] = await this.database.db
      .select()
      .from(alertaRiesgoBienestar)
      .where(eq(alertaRiesgoBienestar.id, alertaOrigenId))
      .limit(1);

    if (!alerta) {
      throw new NotFoundException('Alerta de bienestar no encontrada.');
    }

    if (alerta.contrato_id !== contratoId) {
      throw new DomainValidationError(
        'La alerta de origen no corresponde al contrato especificado.',
      );
    }

    const codigoExpediente = generateUniqueCorrelativo('EXP');

    return this.database.db.transaction(async (tx) => {
      const [expediente] = await tx
        .insert(expedienteRevocatoriaRescate)
        .values({
          contrato_id: contratoId,
          alerta_origen_id: alertaOrigenId,
          codigo_expediente: codigoExpediente,
          causal_revocatoria: causalRevocatoria,
          estado_expediente: EstadoExpedienteRevocatoria.Abierto,
        })
        .returning();

      const [alertaActualizada] = await tx
        .update(alertaRiesgoBienestar)
        .set({ estado_alerta: EstadoAlertaBienestar.EscaladaRevocatoria })
        .where(eq(alertaRiesgoBienestar.id, alertaOrigenId))
        .returning();

      return {
        expediente,
        alerta: alertaActualizada,
      };
    });
  }

  async ejecutarRevocatoria(
    expedienteIdParam: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ): Promise<{
    expediente: typeof expedienteRevocatoriaRescate.$inferSelect;
    contrato: typeof contratoAdopcionResponsable.$inferSelect;
    animal: typeof animalRescatado.$inferSelect;
  }> {
    const expedienteId = requireUuid(expedienteIdParam, 'id');
    const body =
      rawBody === undefined || rawBody === null ? {} : ensureObject(rawBody);

    const fechaEjecucionRecuperacion =
      optionalDate(body, 'fecha_ejecucion_recuperacion') ?? new Date();
    const actaRecuperacionUrl = optionalSafeUrl(
      body,
      'acta_recuperacion_url',
      500,
    );

    const [row] = await this.database.db
      .select({
        expediente: expedienteRevocatoriaRescate,
        contrato: contratoAdopcionResponsable,
        animal: animalRescatado,
      })
      .from(expedienteRevocatoriaRescate)
      .innerJoin(
        contratoAdopcionResponsable,
        eq(
          expedienteRevocatoriaRescate.contrato_id,
          contratoAdopcionResponsable.id,
        ),
      )
      .innerJoin(
        solicitudAdopcion,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .where(
        and(
          eq(expedienteRevocatoriaRescate.id, expedienteId),
          isNull(contratoAdopcionResponsable.eliminado_en),
          isNull(animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException('Expediente de revocatoria no encontrado.');
    }

    if (
      row.expediente.estado_expediente !==
        EstadoExpedienteRevocatoria.Abierto &&
      row.expediente.estado_expediente !==
        EstadoExpedienteRevocatoria.EnEjecucion
    ) {
      throw new InvalidStateTransitionError(
        row.expediente.estado_expediente,
        EstadoExpedienteRevocatoria.Ejecutada,
        `El expediente en estado ${row.expediente.estado_expediente} no puede ejecutarse.`,
      );
    }

    assertTransicionAnimal(row.animal.estado_actual, EstadoAnimal.EnTratamiento);

    return this.database.db.transaction(async (tx) => {
      const [expedienteActualizado] = await tx
        .update(expedienteRevocatoriaRescate)
        .set({
          estado_expediente: EstadoExpedienteRevocatoria.Ejecutada,
          fecha_ejecucion_recuperacion: fechaEjecucionRecuperacion,
          acta_recuperacion_url: actaRecuperacionUrl,
        })
        .where(
          and(
            eq(expedienteRevocatoriaRescate.id, expedienteId),
            inArray(expedienteRevocatoriaRescate.estado_expediente, [
              EstadoExpedienteRevocatoria.Abierto,
              EstadoExpedienteRevocatoria.EnEjecucion,
            ]),
          ),
        )
        .returning();

      if (!expedienteActualizado) {
        throw new ConcurrencyConflictError(
          'El expediente de revocatoria cambió de estado concurrentemente.',
        );
      }

      const [contratoActualizado] = await tx
        .update(contratoAdopcionResponsable)
        .set({ estado_contrato: EstadoContratoAdopcion.Revocado })
        .where(eq(contratoAdopcionResponsable.id, row.contrato.id))
        .returning();

      await tx
        .update(altaMedicaAdopcion)
        .set({ vigente: false })
        .where(eq(altaMedicaAdopcion.animal_id, row.animal.id));

      const [animalActualizado] = await tx
        .update(animalRescatado)
        .set({
          estado_actual: EstadoAnimal.EnTratamiento,
          version: sql`${animalRescatado.version} + 1`,
        })
        .where(
          and(
            eq(animalRescatado.id, row.animal.id),
            eq(animalRescatado.estado_actual, EstadoAnimal.Adoptado),
            eq(animalRescatado.version, row.animal.version),
            isNull(animalRescatado.eliminado_en),
          ),
        )
        .returning();

      if (!animalActualizado) {
        throw new ConcurrencyConflictError(
          'El animal cambió de estado o versión al ejecutar la revocatoria.',
        );
      }

      // Tabla append-only: solo INSERT.
      await tx.insert(historialEstadoAnimal).values({
        animal_id: row.animal.id,
        estado_anterior: EstadoAnimal.Adoptado,
        estado_nuevo: EstadoAnimal.EnTratamiento,
        motivo_cambio: `Revocatoria ejecutada según expediente ${expedienteActualizado.codigo_expediente} (${expedienteActualizado.causal_revocatoria}) (RF-15).`,
        usuario_responsable_id: user.id,
      });

      return {
        expediente: expedienteActualizado,
        contrato: contratoActualizado,
        animal: animalActualizado,
      };
    });
  }
}
