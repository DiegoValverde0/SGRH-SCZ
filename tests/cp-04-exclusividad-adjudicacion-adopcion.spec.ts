import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import {
  ConcurrencyConflictError,
  EspecieAnimal,
  EstadoAnimal,
  EstadoPostulante,
  EstadoReporteRescate,
  EstadoSolicitudAdopcion,
  RolUsuario,
  SexoAnimal,
  TamanoAnimal,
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

describe('CP-04 (Mód. 4 / RN-04): Exclusividad de adjudicación al aprobar adopción', () => {
  beforeEach(async () => {
    await resetTestDatabase(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function crearEscenarioTresSolicitudes() {
    const [coordinador] = await db
      .insert(schema.usuario)
      .values({
        nombre_completo: 'Coordinador Adopciones SCZ',
        email: 'coordinador.cp04@sgrh.test',
        password_hash: 'hash_seguro_prueba',
        rol: RolUsuario.CoordinadorRescatesHogares,
      })
      .returning();

    const [reporte] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte: 'REP-2026-2001',
        zona_ubicacion: 'Urbarí',
        descripcion_situacion: 'Perro rescatado apto para adopción',
        urgencia: UrgenciaRescate.Media,
        estado_reporte: EstadoReporteRescate.Rescatado,
        registrado_por_id: coordinador.id,
      })
      .returning();

    const [animal] = await db
      .insert(schema.animalRescatado)
      .values({
        codigo_unico_animal: 'SCZ-2026-2001',
        nombre_temporal: 'Canela',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Hembra,
        edad_estimada_meses: 18,
        tamano: TamanoAnimal.Mediano,
        estado_actual: EstadoAnimal.ListoParaAdopcion,
        reporte_rescate_id: reporte.id,
        version: 1,
      })
      .returning();

    const datosPostulantes = [
      {
        email: 'postulante1.cp04@sgrh.test',
        ci: '9001001-SC',
        nacimiento: '1995-03-10',
        codigoSol: 'SOL-2026-0001',
      },
      {
        email: 'postulante2.cp04@sgrh.test',
        ci: '9001002-SC',
        nacimiento: '1992-08-20',
        codigoSol: 'SOL-2026-0002',
      },
      {
        email: 'postulante3.cp04@sgrh.test',
        ci: '9001003-SC',
        nacimiento: '1990-01-15',
        codigoSol: 'SOL-2026-0003',
      },
    ];

    const solicitudes: Array<typeof schema.solicitudAdopcion.$inferSelect> = [];
    for (let i = 0; i < datosPostulantes.length; i += 1) {
      const item = datosPostulantes[i];
      const [usuario] = await db
        .insert(schema.usuario)
        .values({
          nombre_completo: `Postulante Prueba ${i + 1}`,
          email: item.email,
          password_hash: 'hash_seguro_prueba',
          rol: RolUsuario.PostulanteAdoptante,
        })
        .returning();

      const [postulante] = await db
        .insert(schema.postulanteAdoptante)
        .values({
          usuario_id: usuario.id,
          ci_documento: item.ci,
          fecha_nacimiento: item.nacimiento,
          ocupacion: 'Profesional Independiente',
          direccion_domicilio: `Calle Los Claveles #${100 + i}`,
          zona_ciudad: 'Equipetrol',
          estado_postulante: EstadoPostulante.Activo,
        })
        .returning();

      const [solicitud] = await db
        .insert(schema.solicitudAdopcion)
        .values({
          codigo_solicitud: item.codigoSol,
          animal_id: animal.id,
          postulante_id: postulante.id,
          puntaje_idoneidad: 88,
          estado_solicitud: EstadoSolicitudAdopcion.VisitaProgramada,
        })
        .returning();

      solicitudes.push(solicitud);
    }

    return { animal, solicitudes };
  }

  it('aprueba atómicamente la solicitud #1, cancela #2 y #3 por adopción y transiciona el animal a EnProcesoAdopcion incrementando version', async () => {
    const { animal, solicitudes } = await crearEscenarioTresSolicitudes();
    const [sol1, sol2, sol3] = solicitudes;

    await db.transaction(async (tx) => {
      const animalUpdated = await tx
        .update(schema.animalRescatado)
        .set({
          estado_actual: EstadoAnimal.EnProcesoAdopcion,
          version: sql<number>`${schema.animalRescatado.version} + 1`,
        })
        .where(
          and(
            eq(schema.animalRescatado.id, animal.id),
            eq(schema.animalRescatado.estado_actual, EstadoAnimal.ListoParaAdopcion),
            eq(schema.animalRescatado.version, 1),
          ),
        )
        .returning();

      if (animalUpdated.length === 0) {
        throw new ConcurrencyConflictError(
          'El expediente del animal fue modificado concurrentemente.',
        );
      }

      await tx
        .update(schema.solicitudAdopcion)
        .set({ estado_solicitud: EstadoSolicitudAdopcion.Aprobada })
        .where(eq(schema.solicitudAdopcion.id, sol1.id));

      await tx
        .update(schema.solicitudAdopcion)
        .set({
          estado_solicitud: EstadoSolicitudAdopcion.CanceladaPorAdopcion,
          motivo_rechazo: 'Cerrada automáticamente por adjudicación exclusiva (RN-04).',
        })
        .where(
          and(
            eq(schema.solicitudAdopcion.animal_id, animal.id),
            ne(schema.solicitudAdopcion.id, sol1.id),
            inArray(schema.solicitudAdopcion.estado_solicitud, [
              EstadoSolicitudAdopcion.Recibida,
              EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
              EstadoSolicitudAdopcion.VisitaProgramada,
            ]),
          ),
        );
    });

    const [[s1], [s2], [s3], [animalActualizado]] = await Promise.all([
      db
        .select()
        .from(schema.solicitudAdopcion)
        .where(eq(schema.solicitudAdopcion.id, sol1.id)),
      db
        .select()
        .from(schema.solicitudAdopcion)
        .where(eq(schema.solicitudAdopcion.id, sol2.id)),
      db
        .select()
        .from(schema.solicitudAdopcion)
        .where(eq(schema.solicitudAdopcion.id, sol3.id)),
      db
        .select()
        .from(schema.animalRescatado)
        .where(eq(schema.animalRescatado.id, animal.id)),
    ]);

    expect(s1.estado_solicitud).toBe(EstadoSolicitudAdopcion.Aprobada);
    expect(s2.estado_solicitud).toBe(EstadoSolicitudAdopcion.CanceladaPorAdopcion);
    expect(s3.estado_solicitud).toBe(EstadoSolicitudAdopcion.CanceladaPorAdopcion);
    expect(animalActualizado.estado_actual).toBe(EstadoAnimal.EnProcesoAdopcion);
    expect(animalActualizado.version).toBe(2);
  });

  it('impide en PostgreSQL aprobar una segunda solicitud para el mismo animal mediante uq_solicitud_adjudicada_por_animal (SQLSTATE 23505)', async () => {
    const { solicitudes } = await crearEscenarioTresSolicitudes();
    const [sol1, sol2] = solicitudes;

    await db
      .update(schema.solicitudAdopcion)
      .set({ estado_solicitud: EstadoSolicitudAdopcion.Aprobada })
      .where(eq(schema.solicitudAdopcion.id, sol1.id));

    let errorDuplicado: unknown;
    try {
      await db
        .update(schema.solicitudAdopcion)
        .set({ estado_solicitud: EstadoSolicitudAdopcion.Aprobada })
        .where(eq(schema.solicitudAdopcion.id, sol2.id));
    } catch (err) {
      errorDuplicado = err;
    }

    expect(errorDuplicado).toBeDefined();
    expect(getPgErrorCode(errorDuplicado)).toBe('23505');
    expect(getPgConstraintName(errorDuplicado)).toBe(
      'uq_solicitud_adjudicada_por_animal',
    );
  });
});
