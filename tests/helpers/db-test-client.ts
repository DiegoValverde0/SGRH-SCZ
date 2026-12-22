import path from 'node:path';
import dotenv from 'dotenv';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../../apps/api/src/db/schema';

const DEFAULT_TEST_DATABASE_URL =
  'postgresql://sgrh_user:sgrh_dev_pass@localhost:5434/sgrh_scz_test';

dotenv.config({
  path: path.resolve(__dirname, '../../.env'),
  override: false,
});

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL?.trim() || DEFAULT_TEST_DATABASE_URL;

export function assertSafeTestDatabaseUrl(urlString: string): void {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new Error(
      `Guardia de seguridad activada: TEST_DATABASE_URL no es una URL válida (${urlString}).`,
    );
  }

  if (parsed.pathname !== '/sgrh_scz_test') {
    throw new Error(
      `Guardia de seguridad activada: TEST_DATABASE_URL debe apuntar a '/sgrh_scz_test'. Recibido pathname: '${parsed.pathname}'.`,
    );
  }
}

assertSafeTestDatabaseUrl(testDatabaseUrl);

export const TABLAS_PUBLICAS_SGRH = [
  'usuario',
  'reporte_rescate',
  'animal_rescatado',
  'ficha_identificacion',
  'evaluacion_conductual',
  'historial_estado_animal',
  'voluntario_hogar_paso',
  'capacidad_hogar',
  'asignacion_hogar_temporal',
  'bitacora_cuidado_hogar',
  'solicitud_relevo_hogar',
  'veterinaria_aliada',
  'protocolo_sanitario_especie',
  'aplicacion_vacuna_tratamiento',
  'registro_esterilizacion',
  'alta_medica_adopcion',
  'postulante_adoptante',
  'solicitud_adopcion',
  'cuestionario_evaluacion',
  'visita_domiciliaria_previa',
  'contrato_adopcion_responsable',
  'calendario_seguimiento',
  'reporte_visita_post_adopcion',
  'alerta_riesgo_bienestar',
  'expediente_revocatoria_rescate',
] as const;

export type TestDb = NodePgDatabase<typeof schema>;

export const testPool = new Pool({
  connectionString: testDatabaseUrl,
});

export const dbTest: TestDb = drizzle(testPool, { schema });

export { schema };

export function createTestDb(): { pool: Pool; db: TestDb } {
  assertSafeTestDatabaseUrl(testDatabaseUrl);
  const pool = new Pool({
    connectionString: testDatabaseUrl,
  });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

/**
 * Limpia las 25 tablas del esquema de pruebas sgrh_scz_test.
 * Usa TRUNCATE ... RESTART IDENTITY CASCADE porque los triggers BEFORE DELETE
 * no bloquean TRUNCATE, preservando intacta la protección RNF-04 contra SQL DELETE.
 */
export async function resetTestDatabase(
  executor: Pool | TestDb = testPool,
): Promise<void> {
  assertSafeTestDatabaseUrl(testDatabaseUrl);

  const tablesList = TABLAS_PUBLICAS_SGRH.map((tabla) => `"public"."${tabla}"`).join(', ');
  const truncateSql = `TRUNCATE TABLE ${tablesList} RESTART IDENTITY CASCADE;`;

  if (executor instanceof Pool) {
    await executor.query(truncateSql);
    return;
  }

  await executor.execute(sql.raw(truncateSql));
}

function extractPgField(
  err: unknown,
  field: 'code' | 'constraint',
): string | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth += 1) {
    const record = current as Record<string, unknown>;
    const value = record[field];
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
    current = record.cause;
  }
  return undefined;
}

export function getPgErrorCode(err: unknown): string | undefined {
  return extractPgField(err, 'code');
}

export function getPgConstraintName(err: unknown): string | undefined {
  return extractPgField(err, 'constraint');
}
