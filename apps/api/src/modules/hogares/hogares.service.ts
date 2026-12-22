import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import {
  AccionSistema,
  ConcurrencyConflictError,
  DomainValidationError,
  ElegibilidadHogarContext,
  EspecieAnimal,
  EstadoAnimal,
  EstadoAnimoAnimal,
  EstadoAsignacionHogar,
  EstadoHabilitacionHogar,
  EstadoSolicitudRelevo,
  ForbiddenRoleError,
  InvalidStateTransitionError,
  MotivoRelevoHogar,
  NivelApetito,
  RankingHogarContext,
  RbacAuthorizationContext,
  RolUsuario,
  TipoRankingHogar,
  TipoVivienda,
} from '@sgrh/domain';
import {
  ensureObject,
  optionalBoolean,
  optionalDate,
  optionalEnum,
  optionalSafeUrl,
  optionalString,
  requireBoolean,
  requireDate,
  requireEnum,
  requireIntegerInRange,
  requireString,
  requireUuid,
} from '../../common/pipes/validation.helpers';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { maskCi, maskPhone } from '../../common/utils/pii-mask.util';
import { DatabaseService } from '../../database/database.service';
import { schema } from '../../db';
import {
  ELEGIBILIDAD_HOGAR_CONTEXT,
  RANKING_HOGAR_CONTEXT,
  RBAC_CONTEXT,
} from '../strategies/strategy-tokens';

type DbExecutor =
  | DatabaseService['db']
  | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

function parseBooleanQuery(
  raw: string | undefined,
  field: string,
): boolean {
  if (raw === undefined || raw === '') {
    return false;
  }
  if (raw === 'true' || raw === '1') {
    return true;
  }
  if (raw === 'false' || raw === '0') {
    return false;
  }
  throw new DomainValidationError(
    `El parámetro '${field}' debe ser 'true' o 'false'.`,
  );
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

export interface ListarHogaresQuery {
  readonly soloConCupoLibre?: string;
  readonly aceptaCuarentena?: string;
  readonly especie?: string;
  readonly estrategiaRanking?: string;
}

export interface HogaresElegiblesQuery {
  readonly estrategiaRanking?: string;
}

export interface ListarAsignacionesQuery {
  readonly animal_id?: string;
  readonly estado_asignacion?: string;
}

export interface ListarRelevosQuery {
  readonly estado_solicitud?: string;
}

interface HogarJoinedRow {
  readonly id: string;
  readonly usuario_id: string;
  readonly nombre_completo: string;
  readonly ci_documento: string;
  readonly telefono_contacto: string;
  readonly zona_domicilio: string;
  readonly tipo_vivienda: typeof schema.voluntarioHogarPaso.$inferSelect.tipo_vivienda;
  readonly tiene_patio_cerrado: boolean;
  readonly estado_habilitacion: typeof schema.voluntarioHogarPaso.$inferSelect.estado_habilitacion;
  readonly fecha_alta: Date;
  readonly capacidad_id: string;
  readonly capacidad_maxima_total: number;
  readonly cupos_ocupados_actuales: number;
  readonly acepta_perros: boolean;
  readonly acepta_gatos: boolean;
  readonly acepta_cuarentena: boolean;
  readonly acepta_cachorros: boolean;
  readonly version: number;
}

@Injectable()
export class HogaresService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(RBAC_CONTEXT) private readonly rbacContext: RbacAuthorizationContext,
    @Inject(ELEGIBILIDAD_HOGAR_CONTEXT)
    private readonly elegibilidadContext: ElegibilidadHogarContext,
    @Inject(RANKING_HOGAR_CONTEXT)
    private readonly rankingContext: RankingHogarContext,
  ) {}

  async listarHogares(query: ListarHogaresQuery, user: AuthenticatedUser) {
    const soloConCupoLibre = parseBooleanQuery(
      query.soloConCupoLibre,
      'soloConCupoLibre',
    );
    const aceptaCuarentena = parseBooleanQuery(
      query.aceptaCuarentena,
      'aceptaCuarentena',
    );
    const especie = optionalEnum(query.especie, EspecieAnimal, 'especie');
    const estrategia =
      optionalEnum(
        query.estrategiaRanking,
        TipoRankingHogar,
        'estrategiaRanking',
      ) ?? TipoRankingHogar.MayorCupoLibre;

    const conditions: SQL[] = [];
    if (soloConCupoLibre) {
      conditions.push(
        sql`${schema.capacidadHogar.cupos_ocupados_actuales} < ${schema.capacidadHogar.capacidad_maxima_total}`,
      );
    }
    if (aceptaCuarentena) {
      conditions.push(eq(schema.capacidadHogar.acepta_cuarentena, true));
    }
    if (especie === EspecieAnimal.Perro) {
      conditions.push(eq(schema.capacidadHogar.acepta_perros, true));
    } else if (especie === EspecieAnimal.Gato) {
      conditions.push(eq(schema.capacidadHogar.acepta_gatos, true));
    }

    const rows = await this.selectHogaresJoined(conditions);
    const ordenados = this.rankingContext.ordenar(
      estrategia,
      {
        especie: especie ?? EspecieAnimal.Perro,
        estado_actual: aceptaCuarentena
          ? EstadoAnimal.EnCuarentena
          : EstadoAnimal.EnTratamiento,
        edad_estimada_meses: 12,
        requiere_patio_cerrado: false,
      },
      rows,
    );

    const canViewPii = this.rbacContext.isAllowed(
      user.rol,
      AccionSistema.VER_DATOS_PERSONALES,
    );
    return ordenados.map((row) => this.serializeHogar(row, canViewPii));
  }

  async buscarHogaresElegibles(
    rawAnimalId: string,
    query: HogaresElegiblesQuery,
    user: AuthenticatedUser,
  ) {
    const animalId = requireUuid(rawAnimalId, 'animalId');
    const estrategia =
      optionalEnum(
        query.estrategiaRanking,
        TipoRankingHogar,
        'estrategiaRanking',
      ) ?? TipoRankingHogar.MayorCupoLibre;

    const [animalRow] = await this.database.db
      .select({
        id: schema.animalRescatado.id,
        especie: schema.animalRescatado.especie,
        estado_actual: schema.animalRescatado.estado_actual,
        edad_estimada_meses: schema.animalRescatado.edad_estimada_meses,
        zona_rescate: schema.reporteRescate.zona_ubicacion,
      })
      .from(schema.animalRescatado)
      .leftJoin(
        schema.reporteRescate,
        eq(schema.animalRescatado.reporte_rescate_id, schema.reporteRescate.id),
      )
      .where(
        and(
          eq(schema.animalRescatado.id, animalId),
          isNull(schema.animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animalRow) {
      throw new NotFoundException('Animal no encontrado.');
    }

    const [evalRow] = await this.database.db
      .select({
        requiere_patio_cerrado:
          schema.evaluacionConductual.requiere_patio_cerrado,
      })
      .from(schema.evaluacionConductual)
      .where(eq(schema.evaluacionConductual.animal_id, animalId))
      .orderBy(
        desc(schema.evaluacionConductual.fecha_evaluacion),
        desc(schema.evaluacionConductual.creado_en),
      )
      .limit(1);

    const hogares = await this.selectHogaresJoined([]);
    const animalParaHogar = {
      especie: animalRow.especie,
      estado_actual: animalRow.estado_actual,
      edad_estimada_meses: animalRow.edad_estimada_meses,
      requiere_patio_cerrado: evalRow?.requiere_patio_cerrado ?? false,
      zona_rescate: animalRow.zona_rescate,
    };

    const elegibles = this.elegibilidadContext.filtrarElegibles(
      animalParaHogar,
      hogares,
    );
    const ordenados = this.rankingContext.ordenar(
      estrategia,
      animalParaHogar,
      elegibles,
    );

    const canViewPii = this.rbacContext.isAllowed(
      user.rol,
      AccionSistema.VER_DATOS_PERSONALES,
    );

    return {
      animal_id: animalRow.id,
      estrategia_ranking: estrategia,
      hogares: ordenados.map((row) => this.serializeHogar(row, canViewPii)),
    };
  }

  async crearHogar(rawBody: unknown) {
    const body = ensureObject(rawBody);
    const usuario_id = requireUuid(body.usuario_id, 'usuario_id');
    const ci_documento = requireString(body, 'ci_documento', 30);
    const telefono_contacto = requireString(body, 'telefono_contacto', 30);
    const zona_domicilio = requireString(body, 'zona_domicilio', 120);
    const tipo_vivienda = requireEnum(
      body.tipo_vivienda,
      TipoVivienda,
      'tipo_vivienda',
    );
    const tiene_patio_cerrado = requireBoolean(body, 'tiene_patio_cerrado');
    const estado_habilitacion =
      optionalEnum(
        body.estado_habilitacion,
        EstadoHabilitacionHogar,
        'estado_habilitacion',
      ) ?? EstadoHabilitacionHogar.Activo;
    const capacidad_maxima_total = requireIntegerInRange(
      body,
      'capacidad_maxima_total',
      1,
      100,
    );
    const acepta_perros = optionalBoolean(body, 'acepta_perros', true);
    const acepta_gatos = optionalBoolean(body, 'acepta_gatos', false);
    const acepta_cuarentena = optionalBoolean(body, 'acepta_cuarentena', false);
    const acepta_cachorros = optionalBoolean(body, 'acepta_cachorros', true);

    return this.database.db.transaction(async (tx) => {
      const [usuarioRow] = await tx
        .select({
          id: schema.usuario.id,
          rol: schema.usuario.rol,
          activo: schema.usuario.activo,
        })
        .from(schema.usuario)
        .where(eq(schema.usuario.id, usuario_id))
        .limit(1);

      if (!usuarioRow) {
        throw new NotFoundException('Usuario no encontrado.');
      }

      if (usuarioRow.rol !== RolUsuario.VoluntarioHogarTemporal) {
        throw new DomainValidationError(
          'El usuario debe tener el rol VoluntarioHogarTemporal para registrar un hogar.',
        );
      }

      if (!usuarioRow.activo) {
        throw new DomainValidationError(
          'No es posible registrar un hogar para un usuario inactivo.',
        );
      }

      const [hogar] = await tx
        .insert(schema.voluntarioHogarPaso)
        .values({
          usuario_id,
          ci_documento,
          telefono_contacto,
          zona_domicilio,
          tipo_vivienda,
          tiene_patio_cerrado,
          estado_habilitacion,
        })
        .returning();

      const [capacidad] = await tx
        .insert(schema.capacidadHogar)
        .values({
          voluntario_hogar_id: hogar.id,
          capacidad_maxima_total,
          cupos_ocupados_actuales: 0,
          acepta_perros,
          acepta_gatos,
          acepta_cuarentena,
          acepta_cachorros,
          version: 1,
        })
        .returning();

      return { hogar, capacidad };
    });
  }

  async actualizarCapacidad(rawHogarId: string, rawBody: unknown) {
    const hogarId = requireUuid(rawHogarId, 'id');
    const body = ensureObject(rawBody);

    const capacidadUpdates: Partial<typeof schema.capacidadHogar.$inferInsert> =
      {};
    let capacidadMaximaSolicitada: number | undefined;

    if (body.capacidad_maxima_total !== undefined) {
      capacidadMaximaSolicitada = requireIntegerInRange(
        body,
        'capacidad_maxima_total',
        1,
        100,
      );
      capacidadUpdates.capacidad_maxima_total = capacidadMaximaSolicitada;
    }
    if (body.acepta_perros !== undefined) {
      capacidadUpdates.acepta_perros = requireBoolean(body, 'acepta_perros');
    }
    if (body.acepta_gatos !== undefined) {
      capacidadUpdates.acepta_gatos = requireBoolean(body, 'acepta_gatos');
    }
    if (body.acepta_cuarentena !== undefined) {
      capacidadUpdates.acepta_cuarentena = requireBoolean(
        body,
        'acepta_cuarentena',
      );
    }
    if (body.acepta_cachorros !== undefined) {
      capacidadUpdates.acepta_cachorros = requireBoolean(
        body,
        'acepta_cachorros',
      );
    }

    const estado_habilitacion =
      body.estado_habilitacion !== undefined
        ? requireEnum(
            body.estado_habilitacion,
            EstadoHabilitacionHogar,
            'estado_habilitacion',
          )
        : undefined;

    const versionEsperada = optionalPositiveInteger(body, 'version_esperada');

    if (
      Object.keys(capacidadUpdates).length === 0 &&
      estado_habilitacion === undefined
    ) {
      throw new DomainValidationError(
        'Debe proporcionar al menos un campo para actualizar la capacidad o habilitación del hogar.',
      );
    }

    return this.database.db.transaction(async (tx) => {
      const [current] = await tx
        .select({
          hogar: schema.voluntarioHogarPaso,
          capacidad: schema.capacidadHogar,
        })
        .from(schema.voluntarioHogarPaso)
        .innerJoin(
          schema.capacidadHogar,
          eq(
            schema.capacidadHogar.voluntario_hogar_id,
            schema.voluntarioHogarPaso.id,
          ),
        )
        .where(eq(schema.voluntarioHogarPaso.id, hogarId))
        .limit(1);

      if (!current) {
        throw new NotFoundException('Hogar temporal no encontrado.');
      }

      if (
        versionEsperada !== undefined &&
        current.capacidad.version !== versionEsperada
      ) {
        throw new ConcurrencyConflictError(
          'La capacidad del hogar fue modificada concurrentemente.',
        );
      }

      if (
        capacidadMaximaSolicitada !== undefined &&
        capacidadMaximaSolicitada < current.capacidad.cupos_ocupados_actuales
      ) {
        throw new DomainValidationError(
          `La capacidad máxima (${capacidadMaximaSolicitada}) no puede ser menor a los cupos ocupados actuales (${current.capacidad.cupos_ocupados_actuales}).`,
        );
      }

      const versionBase = versionEsperada ?? current.capacidad.version;
      const whereConditions: SQL[] = [
        eq(schema.capacidadHogar.id, current.capacidad.id),
        eq(schema.capacidadHogar.version, versionBase),
      ];
      if (capacidadMaximaSolicitada !== undefined) {
        whereConditions.push(
          sql`${schema.capacidadHogar.cupos_ocupados_actuales} <= ${capacidadMaximaSolicitada}`,
        );
      }

      const [capacidadActualizada] = await tx
        .update(schema.capacidadHogar)
        .set({
          ...capacidadUpdates,
          version: sql`${schema.capacidadHogar.version} + 1`,
          actualizado_en: new Date(),
        })
        .where(and(...whereConditions))
        .returning();

      if (!capacidadActualizada) {
        throw new ConcurrencyConflictError(
          'La capacidad del hogar fue modificada concurrentemente o viola el mínimo de cupos ocupados.',
        );
      }

      let hogarActualizado = current.hogar;
      if (estado_habilitacion !== undefined) {
        const [updatedHogar] = await tx
          .update(schema.voluntarioHogarPaso)
          .set({
            estado_habilitacion,
            actualizado_en: new Date(),
          })
          .where(eq(schema.voluntarioHogarPaso.id, hogarId))
          .returning();
        if (!updatedHogar) {
          throw new NotFoundException('Hogar temporal no encontrado.');
        }
        hogarActualizado = updatedHogar;
      }

      return { hogar: hogarActualizado, capacidad: capacidadActualizada };
    });
  }

  async listarAsignaciones(
    query: ListarAsignacionesQuery,
    user: AuthenticatedUser,
  ) {
    const conditions: SQL[] = [];
    if (query.animal_id !== undefined && query.animal_id !== '') {
      conditions.push(
        eq(
          schema.asignacionHogarTemporal.animal_id,
          requireUuid(query.animal_id, 'animal_id'),
        ),
      );
    }
    const estadoAsignacion = optionalEnum(
      query.estado_asignacion,
      EstadoAsignacionHogar,
      'estado_asignacion',
    );
    if (estadoAsignacion !== undefined) {
      conditions.push(
        eq(schema.asignacionHogarTemporal.estado_asignacion, estadoAsignacion),
      );
    }
    if (user.rol === RolUsuario.VoluntarioHogarTemporal) {
      conditions.push(eq(schema.voluntarioHogarPaso.usuario_id, user.id));
    }

    return this.database.db
      .select({
        id: schema.asignacionHogarTemporal.id,
        animal_id: schema.asignacionHogarTemporal.animal_id,
        animal_codigo: schema.animalRescatado.codigo_unico_animal,
        animal_nombre: schema.animalRescatado.nombre_temporal,
        animal_especie: schema.animalRescatado.especie,
        voluntario_hogar_id: schema.asignacionHogarTemporal.voluntario_hogar_id,
        voluntario_usuario_id: schema.voluntarioHogarPaso.usuario_id,
        voluntario_nombre: schema.usuario.nombre_completo,
        zona_domicilio: schema.voluntarioHogarPaso.zona_domicilio,
        fecha_inicio: schema.asignacionHogarTemporal.fecha_inicio,
        fecha_fin_estimada: schema.asignacionHogarTemporal.fecha_fin_estimada,
        fecha_fin_real: schema.asignacionHogarTemporal.fecha_fin_real,
        estado_asignacion: schema.asignacionHogarTemporal.estado_asignacion,
        notas_entrega: schema.asignacionHogarTemporal.notas_entrega,
        version: schema.asignacionHogarTemporal.version,
      })
      .from(schema.asignacionHogarTemporal)
      .innerJoin(
        schema.animalRescatado,
        eq(schema.asignacionHogarTemporal.animal_id, schema.animalRescatado.id),
      )
      .innerJoin(
        schema.voluntarioHogarPaso,
        eq(
          schema.asignacionHogarTemporal.voluntario_hogar_id,
          schema.voluntarioHogarPaso.id,
        ),
      )
      .innerJoin(
        schema.usuario,
        eq(schema.voluntarioHogarPaso.usuario_id, schema.usuario.id),
      )
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.asignacionHogarTemporal.fecha_inicio));
  }

  async listarBitacora(rawAsignacionId: string, user: AuthenticatedUser) {
    const asignacionId = requireUuid(rawAsignacionId, 'id');
    const asignacion = await this.findAsignacionWithOwner(asignacionId);
    this.assertVoluntarioOwnership(user, asignacion.voluntario_usuario_id);

    return this.database.db
      .select()
      .from(schema.bitacoraCuidadoHogar)
      .where(eq(schema.bitacoraCuidadoHogar.asignacion_id, asignacionId))
      .orderBy(desc(schema.bitacoraCuidadoHogar.fecha_registro));
  }

  async listarRelevos(query: ListarRelevosQuery, user: AuthenticatedUser) {
    const conditions: SQL[] = [];
    const estadoSolicitud = optionalEnum(
      query.estado_solicitud,
      EstadoSolicitudRelevo,
      'estado_solicitud',
    );
    if (estadoSolicitud !== undefined) {
      conditions.push(
        eq(schema.solicitudRelevoHogar.estado_solicitud, estadoSolicitud),
      );
    }
    if (user.rol === RolUsuario.VoluntarioHogarTemporal) {
      conditions.push(eq(schema.voluntarioHogarPaso.usuario_id, user.id));
    }

    return this.database.db
      .select({
        id: schema.solicitudRelevoHogar.id,
        asignacion_actual_id: schema.solicitudRelevoHogar.asignacion_actual_id,
        animal_id: schema.asignacionHogarTemporal.animal_id,
        animal_codigo: schema.animalRescatado.codigo_unico_animal,
        animal_nombre: schema.animalRescatado.nombre_temporal,
        voluntario_hogar_id: schema.asignacionHogarTemporal.voluntario_hogar_id,
        voluntario_usuario_id: schema.voluntarioHogarPaso.usuario_id,
        voluntario_nombre: schema.usuario.nombre_completo,
        fecha_solicitud: schema.solicitudRelevoHogar.fecha_solicitud,
        fecha_limite_relevo: schema.solicitudRelevoHogar.fecha_limite_relevo,
        motivo_relevo: schema.solicitudRelevoHogar.motivo_relevo,
        detalle_motivo: schema.solicitudRelevoHogar.detalle_motivo,
        estado_solicitud: schema.solicitudRelevoHogar.estado_solicitud,
        nueva_asignacion_id: schema.solicitudRelevoHogar.nueva_asignacion_id,
      })
      .from(schema.solicitudRelevoHogar)
      .innerJoin(
        schema.asignacionHogarTemporal,
        eq(
          schema.solicitudRelevoHogar.asignacion_actual_id,
          schema.asignacionHogarTemporal.id,
        ),
      )
      .innerJoin(
        schema.animalRescatado,
        eq(schema.asignacionHogarTemporal.animal_id, schema.animalRescatado.id),
      )
      .innerJoin(
        schema.voluntarioHogarPaso,
        eq(
          schema.asignacionHogarTemporal.voluntario_hogar_id,
          schema.voluntarioHogarPaso.id,
        ),
      )
      .innerJoin(
        schema.usuario,
        eq(schema.voluntarioHogarPaso.usuario_id, schema.usuario.id),
      )
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.solicitudRelevoHogar.fecha_solicitud));
  }

  async reasignarRelevo(rawRelevoId: string, rawBody: unknown) {
    const relevoId = requireUuid(rawRelevoId, 'id');
    const body = ensureObject(rawBody);
    const nuevoVoluntarioHogarId = requireUuid(
      body.nuevo_voluntario_hogar_id,
      'nuevo_voluntario_hogar_id',
    );
    const fecha_fin_estimada = optionalDate(body, 'fecha_fin_estimada');
    const notas_entrega = optionalString(body, 'notas_entrega', 2000);
    const versionEsperada = optionalPositiveInteger(body, 'version_esperada');

    return this.database.db.transaction(async (tx) => {
      const [relevo] = await tx
        .select()
        .from(schema.solicitudRelevoHogar)
        .where(eq(schema.solicitudRelevoHogar.id, relevoId))
        .limit(1);

      if (!relevo) {
        throw new NotFoundException('Solicitud de relevo no encontrada.');
      }

      if (
        relevo.estado_solicitud !== EstadoSolicitudRelevo.Pendiente &&
        relevo.estado_solicitud !== EstadoSolicitudRelevo.EnBusqueda
      ) {
        throw new InvalidStateTransitionError(
          relevo.estado_solicitud,
          EstadoSolicitudRelevo.Reasignado,
          'Solo se puede reasignar una solicitud de relevo Pendiente o EnBusqueda.',
        );
      }

      const [asignacionActual] = await tx
        .select()
        .from(schema.asignacionHogarTemporal)
        .where(eq(schema.asignacionHogarTemporal.id, relevo.asignacion_actual_id))
        .limit(1);

      if (!asignacionActual) {
        throw new NotFoundException('Asignación previa no encontrada.');
      }

      if (asignacionActual.estado_asignacion !== EstadoAsignacionHogar.Activa) {
        throw new InvalidStateTransitionError(
          asignacionActual.estado_asignacion,
          EstadoAsignacionHogar.Relevada,
          'La asignación previa ya no se encuentra Activa.',
        );
      }

      if (asignacionActual.voluntario_hogar_id === nuevoVoluntarioHogarId) {
        throw new DomainValidationError(
          'No es posible reasignar el animal al mismo hogar temporal.',
        );
      }

      const [[animal], [evalRow], nuevoHogarRows] = await Promise.all([
        tx
          .select({
            id: schema.animalRescatado.id,
            especie: schema.animalRescatado.especie,
            estado_actual: schema.animalRescatado.estado_actual,
            edad_estimada_meses: schema.animalRescatado.edad_estimada_meses,
          })
          .from(schema.animalRescatado)
          .where(
            and(
              eq(schema.animalRescatado.id, asignacionActual.animal_id),
              isNull(schema.animalRescatado.eliminado_en),
            ),
          )
          .limit(1),
        tx
          .select({
            requiere_patio_cerrado:
              schema.evaluacionConductual.requiere_patio_cerrado,
          })
          .from(schema.evaluacionConductual)
          .where(
            eq(schema.evaluacionConductual.animal_id, asignacionActual.animal_id),
          )
          .orderBy(
            desc(schema.evaluacionConductual.fecha_evaluacion),
            desc(schema.evaluacionConductual.creado_en),
          )
          .limit(1),
        this.selectHogaresJoined(
          [eq(schema.voluntarioHogarPaso.id, nuevoVoluntarioHogarId)],
          tx,
        ),
      ]);

      if (!animal) {
        throw new NotFoundException('Animal no encontrado.');
      }

      const nuevoHogar = nuevoHogarRows[0];
      if (!nuevoHogar) {
        throw new NotFoundException('Nuevo hogar temporal no encontrado.');
      }

      if (
        versionEsperada !== undefined &&
        nuevoHogar.version !== versionEsperada
      ) {
        throw new ConcurrencyConflictError(
          'La capacidad del nuevo hogar fue modificada concurrentemente.',
        );
      }

      this.elegibilidadContext.assertElegible(
        {
          especie: animal.especie,
          estado_actual: animal.estado_actual,
          edad_estimada_meses: animal.edad_estimada_meses,
          requiere_patio_cerrado: evalRow?.requiere_patio_cerrado ?? false,
        },
        nuevoHogar,
      );

      const now = new Date();
      const versionTarget = versionEsperada ?? nuevoHogar.version;

      const [capacidadNuevaActualizada] = await tx
        .update(schema.capacidadHogar)
        .set({
          cupos_ocupados_actuales: sql`${schema.capacidadHogar.cupos_ocupados_actuales} + 1`,
          version: sql`${schema.capacidadHogar.version} + 1`,
          actualizado_en: now,
        })
        .where(
          and(
            eq(schema.capacidadHogar.id, nuevoHogar.capacidad_id),
            eq(schema.capacidadHogar.version, versionTarget),
            sql`${schema.capacidadHogar.cupos_ocupados_actuales} < ${schema.capacidadHogar.capacidad_maxima_total}`,
          ),
        )
        .returning();

      if (!capacidadNuevaActualizada) {
        throw new ConcurrencyConflictError(
          'No hay cupo disponible o la capacidad del nuevo hogar fue modificada concurrentemente.',
        );
      }

      const [asignacionPreviaActualizada] = await tx
        .update(schema.asignacionHogarTemporal)
        .set({
          estado_asignacion: EstadoAsignacionHogar.Relevada,
          fecha_fin_real: now,
          version: sql`${schema.asignacionHogarTemporal.version} + 1`,
          actualizado_en: now,
        })
        .where(
          and(
            eq(schema.asignacionHogarTemporal.id, asignacionActual.id),
            eq(
              schema.asignacionHogarTemporal.estado_asignacion,
              EstadoAsignacionHogar.Activa,
            ),
          ),
        )
        .returning();

      if (!asignacionPreviaActualizada) {
        throw new ConcurrencyConflictError(
          'La asignación previa fue modificada concurrentemente.',
        );
      }

      const [capacidadAnteriorActualizada] = await tx
        .update(schema.capacidadHogar)
        .set({
          cupos_ocupados_actuales: sql`${schema.capacidadHogar.cupos_ocupados_actuales} - 1`,
          version: sql`${schema.capacidadHogar.version} + 1`,
          actualizado_en: now,
        })
        .where(
          and(
            eq(
              schema.capacidadHogar.voluntario_hogar_id,
              asignacionActual.voluntario_hogar_id,
            ),
            sql`${schema.capacidadHogar.cupos_ocupados_actuales} > 0`,
          ),
        )
        .returning();

      if (!capacidadAnteriorActualizada) {
        throw new ConcurrencyConflictError(
          'No fue posible liberar el cupo del hogar temporal anterior.',
        );
      }

      const [nuevaAsignacion] = await tx
        .insert(schema.asignacionHogarTemporal)
        .values({
          animal_id: asignacionActual.animal_id,
          voluntario_hogar_id: nuevoVoluntarioHogarId,
          fecha_inicio: now,
          fecha_fin_estimada,
          notas_entrega,
          estado_asignacion: EstadoAsignacionHogar.Activa,
        })
        .returning();

      const [relevoActualizado] = await tx
        .update(schema.solicitudRelevoHogar)
        .set({
          estado_solicitud: EstadoSolicitudRelevo.Reasignado,
          nueva_asignacion_id: nuevaAsignacion.id,
          actualizado_en: now,
        })
        .where(
          and(
            eq(schema.solicitudRelevoHogar.id, relevoId),
            inArray(schema.solicitudRelevoHogar.estado_solicitud, [
              EstadoSolicitudRelevo.Pendiente,
              EstadoSolicitudRelevo.EnBusqueda,
            ]),
          ),
        )
        .returning();

      if (!relevoActualizado) {
        throw new ConcurrencyConflictError(
          'La solicitud de relevo fue procesada concurrentemente.',
        );
      }

      return {
        relevo: relevoActualizado,
        asignacion_anterior: asignacionPreviaActualizada,
        nueva_asignacion: nuevaAsignacion,
        capacidad_anterior: capacidadAnteriorActualizada,
        capacidad_nueva: capacidadNuevaActualizada,
      };
    });
  }

  async asignarHogar(rawBody: unknown) {
    const body = ensureObject(rawBody);
    const animalId = requireUuid(body.animal_id, 'animal_id');
    const voluntarioHogarId = requireUuid(
      body.voluntario_hogar_id,
      'voluntario_hogar_id',
    );
    const fecha_fin_estimada = optionalDate(body, 'fecha_fin_estimada');
    const notas_entrega = optionalString(body, 'notas_entrega', 2000);
    const versionEsperada = optionalPositiveInteger(body, 'version_esperada');

    const [[animal], [evalRow], hogarRows] = await Promise.all([
      this.database.db
        .select({
          id: schema.animalRescatado.id,
          especie: schema.animalRescatado.especie,
          estado_actual: schema.animalRescatado.estado_actual,
          edad_estimada_meses: schema.animalRescatado.edad_estimada_meses,
        })
        .from(schema.animalRescatado)
        .where(
          and(
            eq(schema.animalRescatado.id, animalId),
            isNull(schema.animalRescatado.eliminado_en),
          ),
        )
        .limit(1),
      this.database.db
        .select({
          requiere_patio_cerrado:
            schema.evaluacionConductual.requiere_patio_cerrado,
        })
        .from(schema.evaluacionConductual)
        .where(eq(schema.evaluacionConductual.animal_id, animalId))
        .orderBy(
          desc(schema.evaluacionConductual.fecha_evaluacion),
          desc(schema.evaluacionConductual.creado_en),
        )
        .limit(1),
      this.selectHogaresJoined([
        eq(schema.voluntarioHogarPaso.id, voluntarioHogarId),
      ]),
    ]);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }

    const hogar = hogarRows[0];
    if (!hogar) {
      throw new NotFoundException('Hogar temporal no encontrado.');
    }

    if (versionEsperada !== undefined && hogar.version !== versionEsperada) {
      throw new ConcurrencyConflictError(
        'La capacidad del hogar fue modificada concurrentemente (CP-02).',
      );
    }

    this.elegibilidadContext.assertElegible(
      {
        especie: animal.especie,
        estado_actual: animal.estado_actual,
        edad_estimada_meses: animal.edad_estimada_meses,
        requiere_patio_cerrado: evalRow?.requiere_patio_cerrado ?? false,
      },
      hogar,
    );

    const versionTarget = versionEsperada ?? hogar.version;

    return this.database.db.transaction(async (tx) => {
      const [capacidadActualizada] = await tx
        .update(schema.capacidadHogar)
        .set({
          cupos_ocupados_actuales: sql`${schema.capacidadHogar.cupos_ocupados_actuales} + 1`,
          version: sql`${schema.capacidadHogar.version} + 1`,
          actualizado_en: new Date(),
        })
        .where(
          and(
            eq(schema.capacidadHogar.id, hogar.capacidad_id),
            eq(schema.capacidadHogar.version, versionTarget),
            sql`${schema.capacidadHogar.cupos_ocupados_actuales} < ${schema.capacidadHogar.capacidad_maxima_total}`,
          ),
        )
        .returning();

      if (!capacidadActualizada) {
        throw new ConcurrencyConflictError(
          'No hay cupo disponible o la capacidad del hogar fue modificada concurrentemente (CP-02).',
        );
      }

      const [asignacion] = await tx
        .insert(schema.asignacionHogarTemporal)
        .values({
          animal_id: animalId,
          voluntario_hogar_id: voluntarioHogarId,
          fecha_fin_estimada,
          notas_entrega,
          estado_asignacion: EstadoAsignacionHogar.Activa,
        })
        .returning();

      return { asignacion, capacidad: capacidadActualizada };
    });
  }

  async finalizarAsignacion(rawAsignacionId: string) {
    const asignacionId = requireUuid(rawAsignacionId, 'id');

    return this.database.db.transaction(async (tx) => {
      const [asignacion] = await tx
        .select()
        .from(schema.asignacionHogarTemporal)
        .where(eq(schema.asignacionHogarTemporal.id, asignacionId))
        .limit(1);

      if (!asignacion) {
        throw new NotFoundException('Asignación de hogar temporal no encontrada.');
      }

      if (asignacion.estado_asignacion !== EstadoAsignacionHogar.Activa) {
        throw new InvalidStateTransitionError(
          asignacion.estado_asignacion,
          EstadoAsignacionHogar.Finalizada,
          'Solo una asignación Activa puede finalizarse.',
        );
      }

      const [asignacionActualizada] = await tx
        .update(schema.asignacionHogarTemporal)
        .set({
          estado_asignacion: EstadoAsignacionHogar.Finalizada,
          fecha_fin_real: new Date(),
          version: sql`${schema.asignacionHogarTemporal.version} + 1`,
          actualizado_en: new Date(),
        })
        .where(
          and(
            eq(schema.asignacionHogarTemporal.id, asignacionId),
            eq(
              schema.asignacionHogarTemporal.estado_asignacion,
              EstadoAsignacionHogar.Activa,
            ),
          ),
        )
        .returning();

      if (!asignacionActualizada) {
        throw new ConcurrencyConflictError(
          'La asignación ya fue finalizada o modificada concurrentemente.',
        );
      }

      const [capacidadActualizada] = await tx
        .update(schema.capacidadHogar)
        .set({
          cupos_ocupados_actuales: sql`${schema.capacidadHogar.cupos_ocupados_actuales} - 1`,
          version: sql`${schema.capacidadHogar.version} + 1`,
          actualizado_en: new Date(),
        })
        .where(
          and(
            eq(
              schema.capacidadHogar.voluntario_hogar_id,
              asignacion.voluntario_hogar_id,
            ),
            sql`${schema.capacidadHogar.cupos_ocupados_actuales} > 0`,
          ),
        )
        .returning();

      if (!capacidadActualizada) {
        throw new ConcurrencyConflictError(
          'No fue posible liberar el cupo del hogar temporal por inconsistencia de concurrencia.',
        );
      }

      return {
        asignacion: asignacionActualizada,
        capacidad: capacidadActualizada,
      };
    });
  }

  async registrarBitacora(
    rawAsignacionId: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ) {
    const asignacionId = requireUuid(rawAsignacionId, 'id');
    const body = ensureObject(rawBody);

    const estado_animo = requireEnum(
      body.estado_animo,
      EstadoAnimoAnimal,
      'estado_animo',
    );
    const apetito = requireEnum(body.apetito, NivelApetito, 'apetito');
    const observacion_diaria = requireString(body, 'observacion_diaria', 4000);
    const evidencia_foto_url = optionalSafeUrl(body, 'evidencia_foto_url', 500);

    const asignacion = await this.findAsignacionWithOwner(asignacionId);
    this.assertVoluntarioOwnership(user, asignacion.voluntario_usuario_id);

    const [registro] = await this.database.db
      .insert(schema.bitacoraCuidadoHogar)
      .values({
        asignacion_id: asignacionId,
        estado_animo,
        apetito,
        observacion_diaria,
        evidencia_foto_url,
      })
      .returning();

    return registro;
  }

  async solicitarRelevo(
    rawAsignacionId: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ) {
    const asignacionId = requireUuid(rawAsignacionId, 'id');
    const body = ensureObject(rawBody);

    const fecha_limite_relevo = requireDate(body, 'fecha_limite_relevo');
    const motivo_relevo = requireEnum(
      body.motivo_relevo,
      MotivoRelevoHogar,
      'motivo_relevo',
    );
    const detalle_motivo = requireString(body, 'detalle_motivo', 4000);

    const asignacion = await this.findAsignacionWithOwner(asignacionId);
    this.assertVoluntarioOwnership(user, asignacion.voluntario_usuario_id);

    if (asignacion.estado_asignacion !== EstadoAsignacionHogar.Activa) {
      throw new InvalidStateTransitionError(
        asignacion.estado_asignacion,
        EstadoSolicitudRelevo.Pendiente,
        'Solo es posible solicitar relevo sobre una asignación Activa.',
      );
    }

    const [relevo] = await this.database.db
      .insert(schema.solicitudRelevoHogar)
      .values({
        asignacion_actual_id: asignacionId,
        fecha_limite_relevo,
        motivo_relevo,
        detalle_motivo,
        estado_solicitud: EstadoSolicitudRelevo.Pendiente,
      })
      .returning();

    return relevo;
  }

  private async selectHogaresJoined(
    conditions: readonly (SQL | undefined)[],
    executor: DbExecutor = this.database.db,
  ): Promise<HogarJoinedRow[]> {
    return executor
      .select({
        id: schema.voluntarioHogarPaso.id,
        usuario_id: schema.voluntarioHogarPaso.usuario_id,
        nombre_completo: schema.usuario.nombre_completo,
        ci_documento: schema.voluntarioHogarPaso.ci_documento,
        telefono_contacto: schema.voluntarioHogarPaso.telefono_contacto,
        zona_domicilio: schema.voluntarioHogarPaso.zona_domicilio,
        tipo_vivienda: schema.voluntarioHogarPaso.tipo_vivienda,
        tiene_patio_cerrado: schema.voluntarioHogarPaso.tiene_patio_cerrado,
        estado_habilitacion: schema.voluntarioHogarPaso.estado_habilitacion,
        fecha_alta: schema.voluntarioHogarPaso.fecha_alta,
        capacidad_id: schema.capacidadHogar.id,
        capacidad_maxima_total: schema.capacidadHogar.capacidad_maxima_total,
        cupos_ocupados_actuales: schema.capacidadHogar.cupos_ocupados_actuales,
        acepta_perros: schema.capacidadHogar.acepta_perros,
        acepta_gatos: schema.capacidadHogar.acepta_gatos,
        acepta_cuarentena: schema.capacidadHogar.acepta_cuarentena,
        acepta_cachorros: schema.capacidadHogar.acepta_cachorros,
        version: schema.capacidadHogar.version,
      })
      .from(schema.voluntarioHogarPaso)
      .innerJoin(
        schema.capacidadHogar,
        eq(
          schema.capacidadHogar.voluntario_hogar_id,
          schema.voluntarioHogarPaso.id,
        ),
      )
      .innerJoin(
        schema.usuario,
        eq(schema.voluntarioHogarPaso.usuario_id, schema.usuario.id),
      )
      .where(conditions.length > 0 ? and(...conditions) : undefined);
  }

  private serializeHogar(row: HogarJoinedRow, canViewPii: boolean) {
    return {
      ...row,
      ci_documento: canViewPii ? row.ci_documento : maskCi(row.ci_documento),
      telefono_contacto: canViewPii
        ? row.telefono_contacto
        : (maskPhone(row.telefono_contacto) ?? '***'),
      cupos_libres: Math.max(
        0,
        row.capacidad_maxima_total - row.cupos_ocupados_actuales,
      ),
    };
  }

  private async findAsignacionWithOwner(asignacionId: string) {
    const [row] = await this.database.db
      .select({
        id: schema.asignacionHogarTemporal.id,
        estado_asignacion: schema.asignacionHogarTemporal.estado_asignacion,
        voluntario_usuario_id: schema.voluntarioHogarPaso.usuario_id,
      })
      .from(schema.asignacionHogarTemporal)
      .innerJoin(
        schema.voluntarioHogarPaso,
        eq(
          schema.asignacionHogarTemporal.voluntario_hogar_id,
          schema.voluntarioHogarPaso.id,
        ),
      )
      .where(eq(schema.asignacionHogarTemporal.id, asignacionId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Asignación de hogar temporal no encontrada.');
    }

    return row;
  }

  private assertVoluntarioOwnership(
    user: AuthenticatedUser,
    ownerUsuarioId: string,
  ): void {
    if (
      user.rol === RolUsuario.VoluntarioHogarTemporal &&
      user.id !== ownerUsuarioId
    ) {
      throw new ForbiddenRoleError(
        'Un voluntario solo puede operar sobre sus propias asignaciones de hogar temporal.',
      );
    }
  }
}
