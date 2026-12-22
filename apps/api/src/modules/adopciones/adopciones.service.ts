import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import {
  AccionSistema,
  CalendarioHitosContext,
  ConcurrencyConflictError,
  DomainValidationError,
  EstadoAnimal,
  EstadoAsignacionHogar,
  EstadoContratoAdopcion,
  EstadoHitoSeguimiento,
  EstadoPostulante,
  EstadoSolicitudAdopcion,
  ForbiddenRoleError,
  PerfilEvaluacionAdopcion,
  PerfilEvaluacionAdopcionContext,
  RbacAuthorizationContext,
  ResultadoVisitaDomiciliaria,
  RolUsuario,
  TipoCalendarioHitos,
  TipoVivienda,
  assertTransicionAnimal,
  assertTransicionSolicitud,
  proyectarContratoPublicoQr,
  type ConductaAnimalCompatibilidad,
  type ContratoVerificacionPublicaDTO,
  type ResultadoCompatibilidadAdopcion,
} from '@sgrh/domain';
import {
  ensureObject,
  optionalBoolean,
  optionalDate,
  optionalDateOnly,
  optionalEnum,
  optionalSafeUrl,
  optionalString,
  requireBoolean,
  requireDate,
  requireEnum,
  requireIntegerInRange,
  requireNumberMin,
  requireUuid,
} from '../../common/pipes/validation.helpers';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateUniqueCorrelativo } from '../../common/utils/code-generator.util';
import { buildContratoAdopcionPdf } from '../../common/utils/contract-pdf.util';
import {
  maskAddress,
  maskCi,
  maskPhone,
} from '../../common/utils/pii-mask.util';
import { DatabaseService } from '../../database/database.service';
import {
  animalRescatado,
  asignacionHogarTemporal,
  calendarioSeguimiento,
  capacidadHogar,
  contratoAdopcionResponsable,
  cuestionarioEvaluacion,
  evaluacionConductual,
  historialEstadoAnimal,
  postulanteAdoptante,
  solicitudAdopcion,
  usuario,
  visitaDomiciliariaPrevia,
} from '../../db/schema';
import {
  CALENDARIO_HITOS_CONTEXT,
  PERFIL_EVALUACION_CONTEXT,
  RBAC_CONTEXT,
} from '../strategies/strategy-tokens';

export interface ContratoListadoDTO {
  readonly id: string;
  readonly solicitud_id: string;
  readonly codigo_solicitud: string;
  readonly numero_contrato: string;
  readonly hash_verificacion_qr: string;
  readonly fecha_firma: Date;
  readonly fecha_entrega_animal: string;
  readonly clausulas_especiales: string | null;
  readonly documento_pdf_url: string | null;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly postulante_id: string;
  readonly adoptante_nombre_completo: string;
  readonly ci_documento: string;
  readonly direccion_domicilio: string;
  readonly telefono_contacto: string | null;
  readonly verificacion_qr_path: string;
}

export interface SolicitudListadoDTO {
  readonly id: string;
  readonly codigo_solicitud: string;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly animal_estado_actual: EstadoAnimal;
  readonly postulante_id: string;
  readonly postulante_nombre_completo: string;
  readonly ci_documento: string;
  readonly direccion_domicilio: string;
  readonly telefono_contacto: string | null;
  readonly evaluador_usuario_id: string | null;
  readonly fecha_postulacion: Date;
  readonly puntaje_idoneidad: number | null;
  readonly estado_solicitud: EstadoSolicitudAdopcion;
  readonly motivo_rechazo: string | null;
  readonly version: number;
}

@Injectable()
export class AdopcionesService {
  constructor(
    private readonly database: DatabaseService,
    @Inject(RBAC_CONTEXT)
    private readonly rbacContext: RbacAuthorizationContext,
    @Inject(PERFIL_EVALUACION_CONTEXT)
    private readonly perfilEvaluacionContext: PerfilEvaluacionAdopcionContext,
    @Inject(CALENDARIO_HITOS_CONTEXT)
    private readonly calendarioHitosContext: CalendarioHitosContext,
  ) {}

  async crearSolicitud(
    rawBody: unknown,
    user: AuthenticatedUser,
  ): Promise<typeof solicitudAdopcion.$inferSelect> {
    const body = ensureObject(rawBody);
    const animalId = requireUuid(body.animal_id, 'animal_id');

    const postulante =
      user.rol === RolUsuario.PostulanteAdoptante
        ? await this.buscarPostulantePorUsuario(user.id)
        : await this.buscarPostulantePorId(
            requireUuid(body.postulante_id, 'postulante_id'),
          );

    if (postulante.estado_postulante === EstadoPostulante.Suspendido) {
      throw new DomainValidationError(
        'El postulante se encuentra suspendido y no puede registrar nuevas solicitudes.',
      );
    }

    const [animal] = await this.database.db
      .select({
        id: animalRescatado.id,
        estado_actual: animalRescatado.estado_actual,
      })
      .from(animalRescatado)
      .where(
        and(
          eq(animalRescatado.id, animalId),
          isNull(animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('El animal especificado no existe.');
    }

    if (animal.estado_actual !== EstadoAnimal.ListoParaAdopcion) {
      throw new DomainValidationError(
        `El animal debe estar en estado ${EstadoAnimal.ListoParaAdopcion} para recibir solicitudes (actual: ${animal.estado_actual}).`,
      );
    }

    const codigoSolicitud = generateUniqueCorrelativo('SOL');

    const [creada] = await this.database.db
      .insert(solicitudAdopcion)
      .values({
        codigo_solicitud: codigoSolicitud,
        animal_id: animal.id,
        postulante_id: postulante.id,
        estado_solicitud: EstadoSolicitudAdopcion.Recibida,
        version: 1,
      })
      .returning();

    return creada;
  }

  async listarSolicitudes(
    query: Record<string, unknown>,
    user: AuthenticatedUser,
  ): Promise<SolicitudListadoDTO[]> {
    const conditions: SQL[] = [];

    if (user.rol === RolUsuario.PostulanteAdoptante) {
      const [postulante] = await this.database.db
        .select({ id: postulanteAdoptante.id })
        .from(postulanteAdoptante)
        .where(eq(postulanteAdoptante.usuario_id, user.id))
        .limit(1);

      if (!postulante) {
        return [];
      }
      conditions.push(eq(solicitudAdopcion.postulante_id, postulante.id));
    }

    if (query.animal_id !== undefined && query.animal_id !== '') {
      conditions.push(
        eq(solicitudAdopcion.animal_id, requireUuid(query.animal_id, 'animal_id')),
      );
    }

    const estadoFiltro = optionalEnum(
      query.estado_solicitud,
      EstadoSolicitudAdopcion,
      'estado_solicitud',
    );
    if (estadoFiltro) {
      conditions.push(eq(solicitudAdopcion.estado_solicitud, estadoFiltro));
    }

    const rows = await this.database.db
      .select({
        id: solicitudAdopcion.id,
        codigo_solicitud: solicitudAdopcion.codigo_solicitud,
        animal_id: solicitudAdopcion.animal_id,
        codigo_unico_animal: animalRescatado.codigo_unico_animal,
        nombre_temporal: animalRescatado.nombre_temporal,
        animal_estado_actual: animalRescatado.estado_actual,
        postulante_id: solicitudAdopcion.postulante_id,
        postulante_nombre_completo: usuario.nombre_completo,
        ci_documento: postulanteAdoptante.ci_documento,
        direccion_domicilio: postulanteAdoptante.direccion_domicilio,
        telefono_contacto: postulanteAdoptante.telefono_contacto,
        evaluador_usuario_id: solicitudAdopcion.evaluador_usuario_id,
        fecha_postulacion: solicitudAdopcion.fecha_postulacion,
        puntaje_idoneidad: solicitudAdopcion.puntaje_idoneidad,
        estado_solicitud: solicitudAdopcion.estado_solicitud,
        motivo_rechazo: solicitudAdopcion.motivo_rechazo,
        version: solicitudAdopcion.version,
      })
      .from(solicitudAdopcion)
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .innerJoin(
        postulanteAdoptante,
        eq(solicitudAdopcion.postulante_id, postulanteAdoptante.id),
      )
      .innerJoin(usuario, eq(postulanteAdoptante.usuario_id, usuario.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(solicitudAdopcion.fecha_postulacion));

    const puedeVerDatosPersonales = this.rbacContext.isAllowed(
      user.rol,
      AccionSistema.VER_DATOS_PERSONALES,
    );

    return rows.map((row) => ({
      ...row,
      ci_documento: puedeVerDatosPersonales
        ? row.ci_documento
        : maskCi(row.ci_documento),
      direccion_domicilio: puedeVerDatosPersonales
        ? row.direccion_domicilio
        : maskAddress(),
      telefono_contacto: puedeVerDatosPersonales
        ? row.telefono_contacto
        : maskPhone(row.telefono_contacto),
    }));
  }

  async retirarSolicitud(
    solicitudIdParam: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ): Promise<typeof solicitudAdopcion.$inferSelect> {
    const solicitudId = requireUuid(solicitudIdParam, 'id');
    const body =
      rawBody === undefined || rawBody === null ? {} : ensureObject(rawBody);
    const motivo = optionalString(body, 'motivo', 1000);

    const [row] = await this.database.db
      .select({
        solicitud: solicitudAdopcion,
        postulante_usuario_id: postulanteAdoptante.usuario_id,
      })
      .from(solicitudAdopcion)
      .innerJoin(
        postulanteAdoptante,
        eq(solicitudAdopcion.postulante_id, postulanteAdoptante.id),
      )
      .where(eq(solicitudAdopcion.id, solicitudId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Solicitud de adopción no encontrada.');
    }

    if (
      user.rol === RolUsuario.PostulanteAdoptante &&
      row.postulante_usuario_id !== user.id
    ) {
      throw new ForbiddenRoleError(
        'Solo puede retirar sus propias solicitudes de adopción.',
      );
    }

    assertTransicionSolicitud(
      row.solicitud.estado_solicitud,
      EstadoSolicitudAdopcion.Retirada,
    );

    const [actualizada] = await this.database.db
      .update(solicitudAdopcion)
      .set({
        estado_solicitud: EstadoSolicitudAdopcion.Retirada,
        motivo_rechazo: motivo ?? row.solicitud.motivo_rechazo,
        version: sql`${solicitudAdopcion.version} + 1`,
      })
      .where(
        and(
          eq(solicitudAdopcion.id, solicitudId),
          eq(solicitudAdopcion.version, row.solicitud.version),
        ),
      )
      .returning();

    if (!actualizada) {
      throw new ConcurrencyConflictError(
        'La solicitud fue modificada concurrentemente al intentar retirarla.',
      );
    }

    return actualizada;
  }

  async enviarCuestionario(
    solicitudIdParam: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ): Promise<{
    solicitud: typeof solicitudAdopcion.$inferSelect;
    cuestionario: typeof cuestionarioEvaluacion.$inferSelect;
    evaluacion: ResultadoCompatibilidadAdopcion;
  }> {
    const solicitudId = requireUuid(solicitudIdParam, 'id');
    const body = ensureObject(rawBody);

    const tipoVivienda = requireEnum(
      body.tipo_vivienda,
      TipoVivienda,
      'tipo_vivienda',
    );
    const esViviendaPropia = requireBoolean(body, 'es_vivienda_propia');
    const autorizacionArrendador = optionalBoolean(
      body,
      'autorizacion_arrendador',
      false,
    );
    const tieneCerramiento = requireBoolean(body, 'tiene_cerramiento');
    const hayNinosMenores = requireBoolean(body, 'hay_ninos_menores');
    const otrasMascotasDetalle = optionalString(
      body,
      'otras_mascotas_detalle',
      1000,
    );
    const horasSoloAlDia = requireIntegerInRange(
      body,
      'horas_solo_al_dia',
      0,
      24,
    );
    const presupuestoMensualEstimado = requireNumberMin(
      body,
      'presupuesto_mensual_estimado',
      0,
    );
    const perfilEvaluacion =
      user.rol === RolUsuario.PostulanteAdoptante
        ? PerfilEvaluacionAdopcion.Estandar
        : (optionalEnum(
            body.perfil_evaluacion,
            PerfilEvaluacionAdopcion,
            'perfil_evaluacion',
          ) ?? PerfilEvaluacionAdopcion.Estandar);

    const [row] = await this.database.db
      .select({
        solicitud: solicitudAdopcion,
        postulante_usuario_id: postulanteAdoptante.usuario_id,
      })
      .from(solicitudAdopcion)
      .innerJoin(
        postulanteAdoptante,
        eq(solicitudAdopcion.postulante_id, postulanteAdoptante.id),
      )
      .where(eq(solicitudAdopcion.id, solicitudId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Solicitud de adopción no encontrada.');
    }

    if (
      user.rol === RolUsuario.PostulanteAdoptante &&
      row.postulante_usuario_id !== user.id
    ) {
      throw new ForbiddenRoleError(
        'Solo puede enviar el cuestionario de sus propias solicitudes de adopción.',
      );
    }

    if (
      row.solicitud.estado_solicitud !== EstadoSolicitudAdopcion.Recibida &&
      row.solicitud.estado_solicitud !==
        EstadoSolicitudAdopcion.EnEvaluacionCuestionario
    ) {
      assertTransicionSolicitud(
        row.solicitud.estado_solicitud,
        EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
      );
    }

    const [ultimaEvaluacion] = await this.database.db
      .select({
        requiere_patio_cerrado: evaluacionConductual.requiere_patio_cerrado,
        apto_con_ninos: evaluacionConductual.apto_con_ninos,
        apto_con_perros: evaluacionConductual.apto_con_perros,
        apto_con_gatos: evaluacionConductual.apto_con_gatos,
        nivel_energia: evaluacionConductual.nivel_energia,
      })
      .from(evaluacionConductual)
      .where(eq(evaluacionConductual.animal_id, row.solicitud.animal_id))
      .orderBy(desc(evaluacionConductual.fecha_evaluacion))
      .limit(1);

    const conducta: ConductaAnimalCompatibilidad = ultimaEvaluacion ?? {
      requiere_patio_cerrado: false,
      apto_con_ninos: true,
    };

    const evaluacion = this.perfilEvaluacionContext.evaluar(perfilEvaluacion, {
      conducta,
      cuestionario: {
        tipo_vivienda: tipoVivienda,
        es_vivienda_propia: esViviendaPropia,
        autorizacion_arrendador: autorizacionArrendador,
        tiene_cerramiento: tieneCerramiento,
        hay_ninos_menores: hayNinosMenores,
        otras_mascotas_detalle: otrasMascotasDetalle,
        horas_solo_al_dia: horasSoloAlDia,
        presupuesto_mensual_estimado: presupuestoMensualEstimado,
      },
    });

    if (row.solicitud.estado_solicitud !== evaluacion.estado_solicitud) {
      assertTransicionSolicitud(
        row.solicitud.estado_solicitud,
        evaluacion.estado_solicitud,
      );
    }

    return this.database.db.transaction(async (tx) => {
      const [cuestionario] = await tx
        .insert(cuestionarioEvaluacion)
        .values({
          solicitud_id: solicitudId,
          tipo_vivienda: tipoVivienda,
          es_vivienda_propia: esViviendaPropia,
          autorizacion_arrendador: autorizacionArrendador,
          tiene_cerramiento: tieneCerramiento,
          hay_ninos_menores: hayNinosMenores,
          otras_mascotas_detalle: otrasMascotasDetalle,
          horas_solo_al_dia: horasSoloAlDia,
          presupuesto_mensual_estimado: presupuestoMensualEstimado.toFixed(2),
          puntaje_calculado: evaluacion.puntaje_idoneidad,
        })
        .onConflictDoUpdate({
          target: cuestionarioEvaluacion.solicitud_id,
          set: {
            tipo_vivienda: tipoVivienda,
            es_vivienda_propia: esViviendaPropia,
            autorizacion_arrendador: autorizacionArrendador,
            tiene_cerramiento: tieneCerramiento,
            hay_ninos_menores: hayNinosMenores,
            otras_mascotas_detalle: otrasMascotasDetalle,
            horas_solo_al_dia: horasSoloAlDia,
            presupuesto_mensual_estimado: presupuestoMensualEstimado.toFixed(2),
            puntaje_calculado: evaluacion.puntaje_idoneidad,
          },
        })
        .returning();

      const [solicitudActualizada] = await tx
        .update(solicitudAdopcion)
        .set({
          puntaje_idoneidad: evaluacion.puntaje_idoneidad,
          estado_solicitud: evaluacion.estado_solicitud,
          motivo_rechazo: evaluacion.motivo_rechazo,
          version: sql`${solicitudAdopcion.version} + 1`,
        })
        .where(
          and(
            eq(solicitudAdopcion.id, solicitudId),
            eq(solicitudAdopcion.version, row.solicitud.version),
          ),
        )
        .returning();

      if (!solicitudActualizada) {
        throw new ConcurrencyConflictError(
          'La solicitud fue modificada concurrentemente al evaluar el cuestionario.',
        );
      }

      return {
        solicitud: solicitudActualizada,
        cuestionario,
        evaluacion,
      };
    });
  }

  async registrarVisitaDomiciliaria(
    solicitudIdParam: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ): Promise<{
    solicitud: typeof solicitudAdopcion.$inferSelect;
    visita: typeof visitaDomiciliariaPrevia.$inferSelect;
  }> {
    const solicitudId = requireUuid(solicitudIdParam, 'id');
    const body = ensureObject(rawBody);

    const resultadoVisita = requireEnum(
      body.resultado_visita,
      ResultadoVisitaDomiciliaria,
      'resultado_visita',
    );
    const fechaProgramada = requireDate(body, 'fecha_programada');
    const fechaRealizada = optionalDate(body, 'fecha_realizada');
    const hallazgosEntorno = optionalString(body, 'hallazgos_entorno', 2000);
    const evidenciaFotograficaUrl = optionalSafeUrl(
      body,
      'evidencia_fotografica_url',
      500,
    );

    const [solicitud] = await this.database.db
      .select()
      .from(solicitudAdopcion)
      .where(eq(solicitudAdopcion.id, solicitudId))
      .limit(1);

    if (!solicitud) {
      throw new NotFoundException('Solicitud de adopción no encontrada.');
    }

    if (
      solicitud.estado_solicitud !==
        EstadoSolicitudAdopcion.EnEvaluacionCuestionario &&
      solicitud.estado_solicitud !== EstadoSolicitudAdopcion.VisitaProgramada
    ) {
      assertTransicionSolicitud(
        solicitud.estado_solicitud,
        EstadoSolicitudAdopcion.VisitaProgramada,
      );
    }

    return this.database.db.transaction(async (tx) => {
      const [visita] = await tx
        .insert(visitaDomiciliariaPrevia)
        .values({
          solicitud_id: solicitudId,
          evaluador_usuario_id: user.id,
          fecha_programada: fechaProgramada,
          fecha_realizada: fechaRealizada,
          resultado_visita: resultadoVisita,
          hallazgos_entorno: hallazgosEntorno,
          evidencia_fotografica_url: evidenciaFotograficaUrl,
        })
        .onConflictDoUpdate({
          target: visitaDomiciliariaPrevia.solicitud_id,
          set: {
            evaluador_usuario_id: user.id,
            fecha_programada: fechaProgramada,
            fecha_realizada: fechaRealizada,
            resultado_visita: resultadoVisita,
            hallazgos_entorno: hallazgosEntorno,
            evidencia_fotografica_url: evidenciaFotograficaUrl,
          },
        })
        .returning();

      const [solicitudActualizada] = await tx
        .update(solicitudAdopcion)
        .set({
          estado_solicitud: EstadoSolicitudAdopcion.VisitaProgramada,
          evaluador_usuario_id: user.id,
          version: sql`${solicitudAdopcion.version} + 1`,
        })
        .where(
          and(
            eq(solicitudAdopcion.id, solicitudId),
            eq(solicitudAdopcion.version, solicitud.version),
          ),
        )
        .returning();

      if (!solicitudActualizada) {
        throw new ConcurrencyConflictError(
          'La solicitud fue modificada concurrentemente al registrar la visita domiciliaria.',
        );
      }

      return { solicitud: solicitudActualizada, visita };
    });
  }

  async aprobarSolicitud(
    solicitudIdParam: string,
    user: AuthenticatedUser,
  ): Promise<{
    solicitud_aprobada: typeof solicitudAdopcion.$inferSelect;
    solicitudes_canceladas_count: number;
    animal: typeof animalRescatado.$inferSelect;
  }> {
    const solicitudId = requireUuid(solicitudIdParam, 'id');

    const [solicitud] = await this.database.db
      .select()
      .from(solicitudAdopcion)
      .where(eq(solicitudAdopcion.id, solicitudId))
      .limit(1);

    if (!solicitud) {
      throw new NotFoundException('Solicitud de adopción no encontrada.');
    }

    if (
      solicitud.estado_solicitud !== EstadoSolicitudAdopcion.VisitaProgramada
    ) {
      assertTransicionSolicitud(
        solicitud.estado_solicitud,
        EstadoSolicitudAdopcion.Aprobada,
      );
    }

    const [visita] = await this.database.db
      .select({
        resultado_visita: visitaDomiciliariaPrevia.resultado_visita,
      })
      .from(visitaDomiciliariaPrevia)
      .where(eq(visitaDomiciliariaPrevia.solicitud_id, solicitudId))
      .limit(1);

    if (
      !visita ||
      visita.resultado_visita !== ResultadoVisitaDomiciliaria.Aprobada
    ) {
      throw new DomainValidationError(
        'La solicitud solo puede aprobarse si existe una visita domiciliaria previa con resultado Aprobada (RF-11).',
      );
    }

    const [animal] = await this.database.db
      .select()
      .from(animalRescatado)
      .where(
        and(
          eq(animalRescatado.id, solicitud.animal_id),
          isNull(animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('Animal asociado a la solicitud no encontrado.');
    }

    return this.database.db.transaction(async (tx) => {
      const [animalActualizado] = await tx
        .update(animalRescatado)
        .set({
          estado_actual: EstadoAnimal.EnProcesoAdopcion,
          version: sql`${animalRescatado.version} + 1`,
        })
        .where(
          and(
            eq(animalRescatado.id, animal.id),
            eq(animalRescatado.estado_actual, EstadoAnimal.ListoParaAdopcion),
            eq(animalRescatado.version, animal.version),
            isNull(animalRescatado.eliminado_en),
          ),
        )
        .returning();

      if (!animalActualizado) {
        throw new ConcurrencyConflictError(
          'Conflicto de concurrencia: el animal ya no está en ListoParaAdopcion o fue modificado por otra operación.',
        );
      }

      const [solicitudAprobada] = await tx
        .update(solicitudAdopcion)
        .set({
          estado_solicitud: EstadoSolicitudAdopcion.Aprobada,
          evaluador_usuario_id: user.id,
          version: sql`${solicitudAdopcion.version} + 1`,
        })
        .where(
          and(
            eq(solicitudAdopcion.id, solicitudId),
            eq(
              solicitudAdopcion.estado_solicitud,
              EstadoSolicitudAdopcion.VisitaProgramada,
            ),
            eq(solicitudAdopcion.version, solicitud.version),
          ),
        )
        .returning();

      if (!solicitudAprobada) {
        throw new ConcurrencyConflictError(
          'La solicitud cambió de estado o versión concurrentemente.',
        );
      }

      const canceladas = await tx
        .update(solicitudAdopcion)
        .set({
          estado_solicitud: EstadoSolicitudAdopcion.CanceladaPorAdopcion,
          motivo_rechazo: `Cancelada automáticamente por aprobación de la solicitud ${solicitudAprobada.codigo_solicitud} sobre el mismo animal (RN-04).`,
          version: sql`${solicitudAdopcion.version} + 1`,
        })
        .where(
          and(
            eq(solicitudAdopcion.animal_id, animal.id),
            ne(solicitudAdopcion.id, solicitudId),
            inArray(solicitudAdopcion.estado_solicitud, [
              EstadoSolicitudAdopcion.Recibida,
              EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
              EstadoSolicitudAdopcion.VisitaProgramada,
            ]),
          ),
        )
        .returning({ id: solicitudAdopcion.id });

      // Tabla append-only: solo INSERT.
      await tx.insert(historialEstadoAnimal).values({
        animal_id: animal.id,
        estado_anterior: EstadoAnimal.ListoParaAdopcion,
        estado_nuevo: EstadoAnimal.EnProcesoAdopcion,
        motivo_cambio: `Aprobación exclusiva de solicitud ${solicitudAprobada.codigo_solicitud} (RN-04).`,
        usuario_responsable_id: user.id,
      });

      return {
        solicitud_aprobada: solicitudAprobada,
        solicitudes_canceladas_count: canceladas.length,
        animal: animalActualizado,
      };
    });
  }

  async generarContrato(
    solicitudIdParam: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ): Promise<{
    contrato: typeof contratoAdopcionResponsable.$inferSelect;
    hitos: Array<typeof calendarioSeguimiento.$inferSelect>;
    verificacion_qr_path: string;
  }> {
    const solicitudId = requireUuid(solicitudIdParam, 'id');
    const body =
      rawBody === undefined || rawBody === null ? {} : ensureObject(rawBody);

    const fechaFirma = optionalDate(body, 'fecha_firma') ?? new Date();
    const fechaEntregaRaw =
      typeof body.fecha_entrega_animal === 'string' &&
      body.fecha_entrega_animal.includes('T')
        ? optionalDate(body, 'fecha_entrega_animal')?.toISOString().slice(0, 10)
        : optionalDateOnly(body, 'fecha_entrega_animal');
    const fechaEntregaAnimal =
      fechaEntregaRaw ?? fechaFirma.toISOString().slice(0, 10);
    const clausulasEspeciales = optionalString(
      body,
      'clausulas_especiales',
      4000,
    );
    const documentoPdfUrl = optionalSafeUrl(body, 'documento_pdf_url', 500);
    const tipoCalendario =
      optionalEnum(
        body.tipo_calendario,
        TipoCalendarioHitos,
        'tipo_calendario',
      ) ?? TipoCalendarioHitos.Estandar30_90_180;

    const [solicitud] = await this.database.db
      .select()
      .from(solicitudAdopcion)
      .where(eq(solicitudAdopcion.id, solicitudId))
      .limit(1);

    if (!solicitud) {
      throw new NotFoundException('Solicitud de adopción no encontrada.');
    }

    if (solicitud.estado_solicitud !== EstadoSolicitudAdopcion.Aprobada) {
      assertTransicionSolicitud(
        solicitud.estado_solicitud,
        EstadoSolicitudAdopcion.ContratoFirmado,
      );
    }

    const [animal] = await this.database.db
      .select()
      .from(animalRescatado)
      .where(
        and(
          eq(animalRescatado.id, solicitud.animal_id),
          isNull(animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('Animal asociado a la solicitud no encontrado.');
    }

    assertTransicionAnimal(animal.estado_actual, EstadoAnimal.Adoptado);

    const numeroContrato = generateUniqueCorrelativo('CTR');
    const hashVerificacionQr = createHash('sha256')
      .update(
        `${numeroContrato}:${solicitud.id}:${animal.id}:${fechaFirma.toISOString()}:${randomBytes(16).toString('hex')}`,
      )
      .digest('hex');

    const hitosPlanificados = this.calendarioHitosContext
      .resolve(tipoCalendario)
      .generarHitos(`${fechaEntregaAnimal}T00:00:00.000Z`);

    return this.database.db.transaction(async (tx) => {
      const [contrato] = await tx
        .insert(contratoAdopcionResponsable)
        .values({
          solicitud_id: solicitud.id,
          numero_contrato: numeroContrato,
          hash_verificacion_qr: hashVerificacionQr,
          fecha_firma: fechaFirma,
          fecha_entrega_animal: fechaEntregaAnimal,
          clausulas_especiales: clausulasEspeciales,
          documento_pdf_url: documentoPdfUrl,
          estado_contrato: EstadoContratoAdopcion.Vigente,
        })
        .returning();

      const [solicitudActualizada] = await tx
        .update(solicitudAdopcion)
        .set({
          estado_solicitud: EstadoSolicitudAdopcion.ContratoFirmado,
          version: sql`${solicitudAdopcion.version} + 1`,
        })
        .where(
          and(
            eq(solicitudAdopcion.id, solicitud.id),
            eq(
              solicitudAdopcion.estado_solicitud,
              EstadoSolicitudAdopcion.Aprobada,
            ),
            eq(solicitudAdopcion.version, solicitud.version),
          ),
        )
        .returning({ id: solicitudAdopcion.id });

      if (!solicitudActualizada) {
        throw new ConcurrencyConflictError(
          'La solicitud ya no se encuentra en estado Aprobada o cambió de versión.',
        );
      }

      const [animalActualizado] = await tx
        .update(animalRescatado)
        .set({
          estado_actual: EstadoAnimal.Adoptado,
          version: sql`${animalRescatado.version} + 1`,
        })
        .where(
          and(
            eq(animalRescatado.id, animal.id),
            eq(animalRescatado.estado_actual, EstadoAnimal.EnProcesoAdopcion),
            eq(animalRescatado.version, animal.version),
            isNull(animalRescatado.eliminado_en),
          ),
        )
        .returning({ id: animalRescatado.id });

      if (!animalActualizado) {
        throw new ConcurrencyConflictError(
          'El animal cambió de estado o versión al emitir el contrato.',
        );
      }

      await tx.insert(historialEstadoAnimal).values({
        animal_id: animal.id,
        estado_anterior: EstadoAnimal.EnProcesoAdopcion,
        estado_nuevo: EstadoAnimal.Adoptado,
        motivo_cambio: `Firma de contrato de adopción responsable ${contrato.numero_contrato}.`,
        usuario_responsable_id: user.id,
      });

      const [asignacionActiva] = await tx
        .select()
        .from(asignacionHogarTemporal)
        .where(
          and(
            eq(asignacionHogarTemporal.animal_id, animal.id),
            eq(
              asignacionHogarTemporal.estado_asignacion,
              EstadoAsignacionHogar.Activa,
            ),
          ),
        )
        .limit(1);

      if (asignacionActiva) {
        const fechaFinReal =
          fechaFirma.getTime() >= asignacionActiva.fecha_inicio.getTime()
            ? fechaFirma
            : asignacionActiva.fecha_inicio;

        const [asignacionFinalizada] = await tx
          .update(asignacionHogarTemporal)
          .set({
            estado_asignacion: EstadoAsignacionHogar.Finalizada,
            fecha_fin_real: fechaFinReal,
            version: sql`${asignacionHogarTemporal.version} + 1`,
          })
          .where(
            and(
              eq(asignacionHogarTemporal.id, asignacionActiva.id),
              eq(
                asignacionHogarTemporal.estado_asignacion,
                EstadoAsignacionHogar.Activa,
              ),
              eq(asignacionHogarTemporal.version, asignacionActiva.version),
            ),
          )
          .returning({ id: asignacionHogarTemporal.id });

        if (!asignacionFinalizada) {
          throw new ConcurrencyConflictError(
            'La asignación de hogar temporal cambió concurrentemente.',
          );
        }

        const [capacidad] = await tx
          .select()
          .from(capacidadHogar)
          .where(
            eq(
              capacidadHogar.voluntario_hogar_id,
              asignacionActiva.voluntario_hogar_id,
            ),
          )
          .limit(1);

        if (capacidad && capacidad.cupos_ocupados_actuales > 0) {
          const [capacidadActualizada] = await tx
            .update(capacidadHogar)
            .set({
              cupos_ocupados_actuales: sql`${capacidadHogar.cupos_ocupados_actuales} - 1`,
              version: sql`${capacidadHogar.version} + 1`,
            })
            .where(
              and(
                eq(capacidadHogar.id, capacidad.id),
                eq(capacidadHogar.version, capacidad.version),
                sql`${capacidadHogar.cupos_ocupados_actuales} >= 1`,
              ),
            )
            .returning({ id: capacidadHogar.id });

          if (!capacidadActualizada) {
            throw new ConcurrencyConflictError(
              'La capacidad del hogar temporal cambió concurrentemente al liberar el cupo.',
            );
          }
        }
      }

      const hitosInsertados = await tx
        .insert(calendarioSeguimiento)
        .values(
          hitosPlanificados.map((hito) => ({
            contrato_id: contrato.id,
            numero_hito: hito.numero_hito,
            tipo_verificacion: hito.tipo_verificacion,
            fecha_programada: hito.fecha_programada.slice(0, 10),
            fecha_limite_tolerancia: hito.fecha_limite_tolerancia.slice(0, 10),
            estado_hito: EstadoHitoSeguimiento.Pendiente,
          })),
        )
        .returning();

      return {
        contrato,
        hitos: hitosInsertados,
        verificacion_qr_path: `/api/contratos/verificar/${hashVerificacionQr}`,
      };
    });
  }

  async listarContratos(
    query: Record<string, unknown>,
    user: AuthenticatedUser,
  ): Promise<ContratoListadoDTO[]> {
    const conditions: SQL[] = [isNull(contratoAdopcionResponsable.eliminado_en)];

    if (user.rol === RolUsuario.PostulanteAdoptante) {
      conditions.push(eq(postulanteAdoptante.usuario_id, user.id));
    }

    const estadoFiltro = optionalEnum(
      query.estado_contrato,
      EstadoContratoAdopcion,
      'estado_contrato',
    );
    if (estadoFiltro) {
      conditions.push(
        eq(contratoAdopcionResponsable.estado_contrato, estadoFiltro),
      );
    }

    const rows = await this.database.db
      .select({
        id: contratoAdopcionResponsable.id,
        solicitud_id: contratoAdopcionResponsable.solicitud_id,
        codigo_solicitud: solicitudAdopcion.codigo_solicitud,
        numero_contrato: contratoAdopcionResponsable.numero_contrato,
        hash_verificacion_qr: contratoAdopcionResponsable.hash_verificacion_qr,
        fecha_firma: contratoAdopcionResponsable.fecha_firma,
        fecha_entrega_animal: contratoAdopcionResponsable.fecha_entrega_animal,
        clausulas_especiales: contratoAdopcionResponsable.clausulas_especiales,
        documento_pdf_url: contratoAdopcionResponsable.documento_pdf_url,
        estado_contrato: contratoAdopcionResponsable.estado_contrato,
        animal_id: animalRescatado.id,
        codigo_unico_animal: animalRescatado.codigo_unico_animal,
        nombre_temporal: animalRescatado.nombre_temporal,
        postulante_id: postulanteAdoptante.id,
        adoptante_nombre_completo: usuario.nombre_completo,
        ci_documento: postulanteAdoptante.ci_documento,
        direccion_domicilio: postulanteAdoptante.direccion_domicilio,
        telefono_contacto: postulanteAdoptante.telefono_contacto,
      })
      .from(contratoAdopcionResponsable)
      .innerJoin(
        solicitudAdopcion,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .innerJoin(
        postulanteAdoptante,
        eq(solicitudAdopcion.postulante_id, postulanteAdoptante.id),
      )
      .innerJoin(usuario, eq(postulanteAdoptante.usuario_id, usuario.id))
      .where(and(...conditions))
      .orderBy(desc(contratoAdopcionResponsable.fecha_firma));

    const puedeVerDatosPersonales = this.rbacContext.isAllowed(
      user.rol,
      AccionSistema.VER_DATOS_PERSONALES,
    );

    return rows.map((row) => ({
      ...row,
      ci_documento: puedeVerDatosPersonales
        ? row.ci_documento
        : maskCi(row.ci_documento),
      direccion_domicilio: puedeVerDatosPersonales
        ? row.direccion_domicilio
        : maskAddress(),
      telefono_contacto: puedeVerDatosPersonales
        ? row.telefono_contacto
        : maskPhone(row.telefono_contacto),
      verificacion_qr_path: `/api/contratos/verificar/${row.hash_verificacion_qr}`,
    }));
  }

  async generarContratoPdf(
    contratoIdParam: string,
    user: AuthenticatedUser,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const contratoId = requireUuid(contratoIdParam, 'id');

    const [row] = await this.database.db
      .select({
        numero_contrato: contratoAdopcionResponsable.numero_contrato,
        hash_verificacion_qr: contratoAdopcionResponsable.hash_verificacion_qr,
        fecha_firma: contratoAdopcionResponsable.fecha_firma,
        fecha_entrega_animal: contratoAdopcionResponsable.fecha_entrega_animal,
        clausulas_especiales: contratoAdopcionResponsable.clausulas_especiales,
        estado_contrato: contratoAdopcionResponsable.estado_contrato,
        codigo_unico_animal: animalRescatado.codigo_unico_animal,
        nombre_temporal: animalRescatado.nombre_temporal,
        postulante_usuario_id: postulanteAdoptante.usuario_id,
      })
      .from(contratoAdopcionResponsable)
      .innerJoin(
        solicitudAdopcion,
        eq(contratoAdopcionResponsable.solicitud_id, solicitudAdopcion.id),
      )
      .innerJoin(
        animalRescatado,
        eq(solicitudAdopcion.animal_id, animalRescatado.id),
      )
      .innerJoin(
        postulanteAdoptante,
        eq(solicitudAdopcion.postulante_id, postulanteAdoptante.id),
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
        'Solo puede descargar el PDF de sus propios contratos de adopción.',
      );
    }

    const buffer = buildContratoAdopcionPdf({
      numero_contrato: row.numero_contrato,
      codigo_unico_animal: row.codigo_unico_animal,
      nombre_temporal: row.nombre_temporal,
      estado_contrato: row.estado_contrato,
      fecha_firma_iso: row.fecha_firma.toISOString(),
      fecha_entrega_animal: row.fecha_entrega_animal,
      hash_verificacion_qr: row.hash_verificacion_qr,
      clausulas_especiales: row.clausulas_especiales,
      verificacion_url: `/api/contratos/verificar/${row.hash_verificacion_qr}`,
    });

    const safeNumero = row.numero_contrato.replace(/[^a-zA-Z0-9._-]/g, '_');
    return {
      filename: `contrato-${safeNumero}.pdf`,
      buffer,
    };
  }

  async verificarContratoPublicoQr(
    hashQr: string,
  ): Promise<ContratoVerificacionPublicaDTO> {
    const hashLimpio = typeof hashQr === 'string' ? hashQr.trim() : '';
    if (hashLimpio.length === 0 || hashLimpio.length > 128) {
      throw new NotFoundException(
        'Contrato no encontrado para el código QR indicado.',
      );
    }

    const [row] = await this.database.db
      .select({
        numero_contrato: contratoAdopcionResponsable.numero_contrato,
        codigo_unico_animal: animalRescatado.codigo_unico_animal,
        estado_contrato: contratoAdopcionResponsable.estado_contrato,
        fecha_entrega_animal: contratoAdopcionResponsable.fecha_entrega_animal,
      })
      .from(contratoAdopcionResponsable)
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
          eq(contratoAdopcionResponsable.hash_verificacion_qr, hashLimpio),
          isNull(contratoAdopcionResponsable.eliminado_en),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException(
        'Contrato no encontrado para el código QR indicado.',
      );
    }

    return proyectarContratoPublicoQr(row);
  }

  private async buscarPostulantePorUsuario(
    usuarioId: string,
  ): Promise<typeof postulanteAdoptante.$inferSelect> {
    const [postulante] = await this.database.db
      .select()
      .from(postulanteAdoptante)
      .where(eq(postulanteAdoptante.usuario_id, usuarioId))
      .limit(1);

    if (!postulante) {
      throw new NotFoundException(
        'No existe un perfil de postulante adoptante asociado a su usuario.',
      );
    }
    return postulante;
  }

  private async buscarPostulantePorId(
    postulanteId: string,
  ): Promise<typeof postulanteAdoptante.$inferSelect> {
    const [postulante] = await this.database.db
      .select()
      .from(postulanteAdoptante)
      .where(eq(postulanteAdoptante.id, postulanteId))
      .limit(1);

    if (!postulante) {
      throw new NotFoundException(
        'El postulante adoptante especificado no existe.',
      );
    }
    return postulante;
  }
}
