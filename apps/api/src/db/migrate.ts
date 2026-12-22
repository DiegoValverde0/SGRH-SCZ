import * as path from 'path';
import * as dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

dotenv.config({
  path: path.resolve(__dirname, '../../../../.env'),
  override: false,
});

function extractDatabaseName(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    return parsed.pathname.replace(/^\//, '') || 'postgresql';
  } catch {
    return 'postgresql';
  }
}

async function runMigrations(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL no está definida en el entorno.');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool);

  try {
    await migrate(db, {
      migrationsFolder: path.resolve(__dirname, '../../drizzle'),
    });
    console.info(
      JSON.stringify({
        status: 'migraciones_aplicadas',
        database: extractDatabaseName(databaseUrl),
      }),
    );
  } finally {
    await pool.end();
  }
}

runMigrations().catch((error: unknown) => {
  console.error(
    'Error ejecutando migraciones SGRH-SCZ:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
