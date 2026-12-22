import { and, eq, lt, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import {
  ConcurrencyConflictError,
  EspecieAnimal,
  EstadoAnimal,
  EstadoAsignacionHogar,
  EstadoHabilitacionHogar,
  EstadoReporteRescate,
  RolUsuario,
  SexoAnimal,
  TamanoAnimal,
  TipoVivienda,
  UrgenciaRescate,
} from '@sgrh/domain';
import {
  createTestDb,
  getPgConstraintName,
  getPgErrorCode,
  resetTestDatabase,
  schema,
} from './helpers/db-test-client';

const { pool, db } = createTestDb();

describe('CP-02 (Mód. 2 / RN-02 / DEF-01): Control de concurrencia en último cupo de hogar', () => {
  beforeEach(async () => {
    await resetTestDatabase(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function crearEscenarioHogarConUltimoCupo() {
    const [coordinador] = await db
      .insert(schema.usuario)
      .values({
        nombre_completo: 'Coordinador Rescates SCZ',
        email: 'coordinador.cp02@sgrh.test',
        password_hash: 'hash_seguro_prueba',
        rol: RolUsuario.CoordinadorRescatesHogares,
      })
      .returning();

    const [usuarioVoluntario] = await db
      .insert(schema.usuario)
      .values({
        nombre_completo: 'Voluntario Hogar SCZ',
        email: 'voluntario.cp02@sgrh.test',
        password_hash: 'hash_seguro_prueba',
        rol: RolUsuario.VoluntarioHogarTemporal,
      })
      .returning();

    const [voluntario] = await db
      .insert(schema.voluntarioHogarPaso)
      .values({
        usuario_id: usuarioVoluntario.id,
        ci_documento: '7894561-SC',
        telefono_contacto: '70011223',
        zona_domicilio: 'Equipetrol',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
      })
      .returning();

    const [capacidad] = await db
      .insert(schema.capacidadHogar)
      .values({
        voluntario_hogar_id: voluntario.id,
        capacidad_maxima_total: 2,
        cupos_ocupados_actuales: 1,
        acepta_perros: true,
        acepta_gatos: true,
        acepta_cuarentena: true,
        acepta_cachorros: true,
        version: 1,
      })
      .returning();

    const [reporte] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte: 'REP-2026-1001',
        zona_ubicacion: '4to Anillo Norte',
        descripcion_situacion: 'Dos cachorros rescatados en canal de drenaje',
        urgencia: UrgenciaRescate.Alta,
        estado_reporte: EstadoReporteRescate.Rescatado,
        registrado_por_id: coordinador.id,
      })
      .returning();

    const [animal1, animal2] = await db
      .insert(schema.animalRescatado)
      .values([
        {
          codigo_unico_animal: 'SCZ-2026-1001',
          nombre_temporal: 'Toby',
          especie: EspecieAnimal.Perro,
          raza_mestizaje: 'Mestizo',
          sexo: SexoAnimal.Macho,
          edad_estimada_meses: 6,
          tamano: TamanoAnimal.Mediano,
          estado_actual: EstadoAnimal.EnCuarentena,
          reporte_rescate_id: reporte.id,
        },
        {
          codigo_unico_animal: 'SCZ-2026-1002',
          nombre_temporal: 'Luna',
          especie: EspecieAnimal.Perro,
          raza_mestizaje: 'Mestizo',
          sexo: SexoAnimal.Hembra,
          edad_estimada_meses: 7,
          tamano: TamanoAnimal.Mediano,
          estado_actual: EstadoAnimal.EnCuarentena,
          reporte_rescate_id: reporte.id,
        },
      ])
      .returning();

    return { voluntario, capacidad, animal1, animal2 };
  }

  async function asignarHogarConBloqueoOptimista(params: {
    capacidadId: string;
    voluntarioHogarId: string;
    animalId: string;
    versionEsperada: number;
  }) {
    return db.transaction(async (tx) => {
      const actualizadas = await tx
        .update(schema.capacidadHogar)
        .set({
          cupos_ocupados_actuales: sql<number>`${schema.capacidadHogar.cupos_ocupados_actuales} + 1`,
          version: sql<number>`${schema.capacidadHogar.version} + 1`,
        })
        .where(
          and(
            eq(schema.capacidadHogar.id, params.capacidadId),
            eq(schema.capacidadHogar.version, params.versionEsperada),
            lt(
              schema.capacidadHogar.cupos_ocupados_actuales,
              schema.capacidadHogar.capacidad_maxima_total,
            ),
          ),
        )
        .returning();

      if (actualizadas.length === 0) {
        throw new ConcurrencyConflictError(
          'No se pudo reservar el cupo en CapacidadHogar por conflicto de concurrencia o capacidad llena.',
        );
      }

      const [asignacion] = await tx
        .insert(schema.asignacionHogarTemporal)
        .values({
          animal_id: params.animalId,
          voluntario_hogar_id: params.voluntarioHogarId,
          estado_asignacion: EstadoAsignacionHogar.Activa,
          notas_entrega: 'Asignación concurrente de prueba CP-02',
        })
        .returning();

      return asignacion;
    });
  }

  it('confirma exactamente 1 asignación y rechaza la segunda con ConcurrencyConflictError al competir por el último cupo', async () => {
    const { voluntario, capacidad, animal1, animal2 } =
      await crearEscenarioHogarConUltimoCupo();

    const resultados = await Promise.allSettled([
      asignarHogarConBloqueoOptimista({
        capacidadId: capacidad.id,
        voluntarioHogarId: voluntario.id,
        animalId: animal1.id,
        versionEsperada: 1,
      }),
      asignarHogarConBloqueoOptimista({
        capacidadId: capacidad.id,
        voluntarioHogarId: voluntario.id,
        animalId: animal2.id,
        versionEsperada: 1,
      }),
    ]);

    const cumplidas = resultados.filter(
      (
        r,
      ): r is PromiseFulfilledResult<
        Awaited<ReturnType<typeof asignarHogarConBloqueoOptimista>>
      > => r.status === 'fulfilled',
    );
    const rechazadas = resultados.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );

    expect(cumplidas).toHaveLength(1);
    expect(rechazadas).toHaveLength(1);
    expect(rechazadas[0].reason).toBeInstanceOf(ConcurrencyConflictError);

    const [capacidadActualizada] = await db
      .select()
      .from(schema.capacidadHogar)
      .where(eq(schema.capacidadHogar.id, capacidad.id));

    expect(capacidadActualizada.cupos_ocupados_actuales).toBe(2);
    expect(capacidadActualizada.version).toBe(2);

    const asignaciones = await db
      .select()
      .from(schema.asignacionHogarTemporal)
      .where(eq(schema.asignacionHogarTemporal.voluntario_hogar_id, voluntario.id));

    expect(asignaciones).toHaveLength(1);
    expect(asignaciones[0].estado_asignacion).toBe(EstadoAsignacionHogar.Activa);
  });

  it('impide a nivel PostgreSQL superar capacidad_maxima_total mediante CHECK chk_capacidad_ocupados_rango (SQLSTATE 23514)', async () => {
    const { capacidad } = await crearEscenarioHogarConUltimoCupo();

    let errorExceso: unknown;
    try {
      await db
        .update(schema.capacidadHogar)
        .set({ cupos_ocupados_actuales: 3 })
        .where(eq(schema.capacidadHogar.id, capacidad.id));
    } catch (err) {
      errorExceso = err;
    }

    expect(errorExceso).toBeDefined();
    expect(getPgErrorCode(errorExceso)).toBe('23514');
    expect(getPgConstraintName(errorExceso)).toBe('chk_capacidad_ocupados_rango');

    let errorNegativo: unknown;
    try {
      await db
        .update(schema.capacidadHogar)
        .set({ cupos_ocupados_actuales: -1 })
        .where(eq(schema.capacidadHogar.id, capacidad.id));
    } catch (err) {
      errorNegativo = err;
    }

    expect(errorNegativo).toBeDefined();
    expect(getPgErrorCode(errorNegativo)).toBe('23514');
    expect(getPgConstraintName(errorNegativo)).toBe('chk_capacidad_ocupados_rango');
  });
});
