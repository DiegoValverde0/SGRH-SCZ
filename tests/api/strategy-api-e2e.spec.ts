import 'reflect-metadata';
import { hash } from 'bcrypt';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  EspecieAnimal,
  EstadoAnimal,
  EstadoHabilitacionHogar,
  EstadoPostulante,
  EstadoProcedimientoEsterilizacion,
  EstadoReporteRescate,
  EstadoSolicitudAdopcion,
  RolUsuario,
  SexoAnimal,
  TamanoAnimal,
  TipoRequisitoSanitario,
  TipoVivienda,
  UrgenciaRescate,
} from '@sgrh/domain';
import { AppModule } from '../../apps/api/src/app.module';
import {
  createTestDb,
  resetTestDatabase,
  schema,
  testDatabaseUrl,
} from '../helpers/db-test-client';

const TEST_PASSWORD = 'TestPassword2026!';
const { pool, db } = createTestDb();

let app: INestApplication;
let baseUrl: string;
let originalDatabaseUrl: string | undefined;
let originalAuthSecret: string | undefined;
let passwordHash: string;

async function apiRequest(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  return { status: response.status, json };
}

async function login(email: string): Promise<string> {
  const res = await apiRequest('POST', '/auth/login', {
    body: { email, password: TEST_PASSWORD },
  });
  expect(res.status).toBe(200);
  return String(res.json.access_token);
}

describe('API E2E (NestJS 11 + Strategy Pattern) — CP-01..CP-05, CP-08, CP-09', () => {
  beforeAll(async () => {
    originalDatabaseUrl = process.env.DATABASE_URL;
    originalAuthSecret = process.env.AUTH_TOKEN_SECRET;
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.AUTH_TOKEN_SECRET = 'test-only-ephemeral-secret-sgrh-scz-2026-32bytes';
    passwordHash = await hash(TEST_PASSWORD, 4);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api');
    await app.listen(0);
    const url = await app.getUrl();
    baseUrl = `${url}/api`;
  });

  beforeEach(async () => {
    await resetTestDatabase(pool);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    await pool.end();
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
    if (originalAuthSecret === undefined) {
      delete process.env.AUTH_TOKEN_SECRET;
    } else {
      process.env.AUTH_TOKEN_SECRET = originalAuthSecret;
    }
  });

  async function seedUsuariosBase() {
    const inserted = await db
      .insert(schema.usuario)
      .values([
        {
          nombre_completo: 'Admin Test',
          email: 'admin@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.AdministradorRefugio,
        },
        {
          nombre_completo: 'Coord Test',
          email: 'coord@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.CoordinadorRescatesHogares,
        },
        {
          nombre_completo: 'Vet Test',
          email: 'vet@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.MedicoVeterinarioAliado,
        },
        {
          nombre_completo: 'Eval Test',
          email: 'eval@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.EvaluadorAdopciones,
        },
        {
          nombre_completo: 'Vol Test',
          email: 'vol@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.VoluntarioHogarTemporal,
        },
        {
          nombre_completo: 'Post1 Test',
          email: 'post1@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.PostulanteAdoptante,
        },
        {
          nombre_completo: 'Post2 Test',
          email: 'post2@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.PostulanteAdoptante,
        },
        {
          nombre_completo: 'Post3 Test',
          email: 'post3@test.local',
          password_hash: passwordHash,
          rol: RolUsuario.PostulanteAdoptante,
        },
      ])
      .returning();

    const byEmail = new Map(inserted.map((u) => [u.email, u]));
    return {
      admin: byEmail.get('admin@test.local')!,
      coord: byEmail.get('coord@test.local')!,
      vet: byEmail.get('vet@test.local')!,
      evaluador: byEmail.get('eval@test.local')!,
      vol: byEmail.get('vol@test.local')!,
      post1: byEmail.get('post1@test.local')!,
      post2: byEmail.get('post2@test.local')!,
      post3: byEmail.get('post3@test.local')!,
    };
  }

  it('CP-01 y CP-05 (HTTP): /alta-medica exige JWT (401), deniega Voluntario (403), bloquea sin esterilización (422) y aprueba con esterilización (201)', async () => {
    const users = await seedUsuariosBase();
    const [vetClinica] = await db
      .insert(schema.veterinariaAliada)
      .values({
        nombre_clinica: 'Clínica E2E',
        nit_registro: 'NIT-E2E-0001',
        direccion: 'Equipetrol',
        telefono_emergencia: '3330000',
      })
      .returning();

    const [protoVacuna] = await db
      .insert(schema.protocoloSanitarioEspecie)
      .values([
        {
          especie: EspecieAnimal.Perro,
          nombre_requisito: 'Vacuna Séxtuple',
          tipo_requisito: TipoRequisitoSanitario.Vacuna,
          edad_minima_meses: 2,
          es_obligatorio_adopcion: true,
          orden_secuencia: 1,
        },
        {
          especie: EspecieAnimal.Perro,
          nombre_requisito: 'Esterilización quirúrgica',
          tipo_requisito: TipoRequisitoSanitario.Esterilizacion,
          edad_minima_meses: 4,
          es_obligatorio_adopcion: true,
          orden_secuencia: 2,
        },
      ])
      .returning();

    const [reporte] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte: 'REP-2026-9001',
        zona_ubicacion: '4to Anillo Norte',
        descripcion_situacion: 'Rescate E2E CP-01/CP-05',
        urgencia: UrgenciaRescate.Alta,
        estado_reporte: EstadoReporteRescate.Rescatado,
        registrado_por_id: users.coord.id,
      })
      .returning();

    const [animal] = await db
      .insert(schema.animalRescatado)
      .values({
        codigo_unico_animal: 'SCZ-2026-9001',
        nombre_temporal: 'Max',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Macho,
        edad_estimada_meses: 18,
        tamano: TamanoAnimal.Mediano,
        estado_actual: EstadoAnimal.EnTratamiento,
        reporte_rescate_id: reporte.id,
      })
      .returning();

    // 1. Sin autenticación -> 401
    const sinAuth = await apiRequest(
      'POST',
      `/animales/${animal.id}/alta-medica`,
      { body: {} },
    );
    expect(sinAuth.status).toBe(401);

    // 2. VoluntarioHogarTemporal -> 403 Forbidden (CP-05)
    const volToken = await login('vol@test.local');
    const cp05 = await apiRequest(
      'POST',
      `/animales/${animal.id}/alta-medica`,
      { token: volToken, body: {} },
    );
    expect(cp05.status).toBe(403);
    expect(cp05.json.code).toBe('FORBIDDEN_ROLE');

    // 3. MedicoVeterinarioAliado registra vacuna pero NO esterilización -> 422 (CP-01)
    const vetToken = await login('vet@test.local');
    const vacRes = await apiRequest('POST', `/animales/${animal.id}/vacunas`, {
      token: vetToken,
      body: {
        protocolo_id: protoVacuna.id,
        veterinaria_id: vetClinica.id,
        fecha_aplicacion: '2026-12-01T10:00:00.000Z',
      },
    });
    expect(vacRes.status).toBe(201);

    const cp01Blocked = await apiRequest(
      'POST',
      `/animales/${animal.id}/alta-medica`,
      { token: vetToken, body: { observaciones_finales: 'Intento sin cirugía' } },
    );
    expect(cp01Blocked.status).toBe(422);
    expect(cp01Blocked.json.code).toBe('DOMAIN_VALIDATION_ERROR');

    const [stillInTreatment] = await db
      .select()
      .from(schema.animalRescatado)
      .where(eq(schema.animalRescatado.id, animal.id));
    expect(stillInTreatment.estado_actual).toBe(EstadoAnimal.EnTratamiento);

    // 4. Registra esterilización Realizada -> Alta médica 201 y ListoParaAdopcion
    const estRes = await apiRequest(
      'POST',
      `/animales/${animal.id}/esterilizacion`,
      {
        token: vetToken,
        body: {
          veterinaria_id: vetClinica.id,
          estado_procedimiento: EstadoProcedimientoEsterilizacion.Realizada,
          fecha_cirugia: '2026-12-05T15:00:00.000Z',
        },
      },
    );
    expect(estRes.status).toBe(201);

    const altaOk = await apiRequest(
      'POST',
      `/animales/${animal.id}/alta-medica`,
      { token: vetToken, body: { observaciones_finales: 'Apto completo' } },
    );
    expect(altaOk.status).toBe(201);

    const [ready] = await db
      .select()
      .from(schema.animalRescatado)
      .where(eq(schema.animalRescatado.id, animal.id));
    expect(ready.estado_actual).toBe(EstadoAnimal.ListoParaAdopcion);
  });

  it('CP-02 (HTTP): 2 peticiones simultáneas POST /api/asignaciones-hogar sobre último cupo confirman exactamente 1 (201) y rechazan 1 (409)', async () => {
    const users = await seedUsuariosBase();
    const coordToken = await login('coord@test.local');

    const [hogar] = await db
      .insert(schema.voluntarioHogarPaso)
      .values({
        usuario_id: users.vol.id,
        ci_documento: '7771111-SC',
        telefono_contacto: '70099999',
        zona_domicilio: 'Equipetrol',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
      })
      .returning();

    const [capacidad] = await db
      .insert(schema.capacidadHogar)
      .values({
        voluntario_hogar_id: hogar.id,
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
        codigo_reporte: 'REP-2026-9002',
        zona_ubicacion: 'Equipetrol',
        descripcion_situacion: 'Dos perros para CP-02 HTTP',
        urgencia: UrgenciaRescate.Alta,
        estado_reporte: EstadoReporteRescate.Rescatado,
        registrado_por_id: users.coord.id,
      })
      .returning();

    const [a1, a2] = await db
      .insert(schema.animalRescatado)
      .values([
        {
          codigo_unico_animal: 'SCZ-2026-9002',
          nombre_temporal: 'Bruno',
          especie: EspecieAnimal.Perro,
          raza_mestizaje: 'Mestizo',
          sexo: SexoAnimal.Macho,
          edad_estimada_meses: 10,
          tamano: TamanoAnimal.Mediano,
          estado_actual: EstadoAnimal.EnCuarentena,
          reporte_rescate_id: reporte.id,
        },
        {
          codigo_unico_animal: 'SCZ-2026-9003',
          nombre_temporal: 'Nina',
          especie: EspecieAnimal.Perro,
          raza_mestizaje: 'Mestizo',
          sexo: SexoAnimal.Hembra,
          edad_estimada_meses: 12,
          tamano: TamanoAnimal.Mediano,
          estado_actual: EstadoAnimal.EnCuarentena,
          reporte_rescate_id: reporte.id,
        },
      ])
      .returning();

    const [r1, r2] = await Promise.all([
      apiRequest('POST', '/asignaciones-hogar', {
        token: coordToken,
        body: {
          animal_id: a1.id,
          voluntario_hogar_id: hogar.id,
          version_esperada: capacidad.version,
        },
      }),
      apiRequest('POST', '/asignaciones-hogar', {
        token: coordToken,
        body: {
          animal_id: a2.id,
          voluntario_hogar_id: hogar.id,
          version_esperada: capacidad.version,
        },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const [capFinal] = await db
      .select()
      .from(schema.capacidadHogar)
      .where(eq(schema.capacidadHogar.id, capacidad.id));
    expect(capFinal.cupos_ocupados_actuales).toBe(2);
    expect(capFinal.version).toBe(2);
  });

  it('CP-03, CP-04, CP-08 y CP-09 (HTTP): scoring RN-03, adjudicación exclusiva RN-04, QR sin PII RNF-02 y escalamiento RN-05', async () => {
    const users = await seedUsuariosBase();
    const evalToken = await login('eval@test.local');
    const post1Token = await login('post1@test.local');
    const coordToken = await login('coord@test.local');

    const [reporte] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte: 'REP-2026-9004',
        zona_ubicacion: 'Urbarí',
        descripcion_situacion: 'Flujo completo de adopción E2E',
        urgencia: UrgenciaRescate.Media,
        estado_reporte: EstadoReporteRescate.Rescatado,
        registrado_por_id: users.coord.id,
      })
      .returning();

    const [animal] = await db
      .insert(schema.animalRescatado)
      .values({
        codigo_unico_animal: 'SCZ-2026-9004',
        nombre_temporal: 'Canela',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Hembra,
        edad_estimada_meses: 18,
        tamano: TamanoAnimal.Mediano,
        estado_actual: EstadoAnimal.ListoParaAdopcion,
        reporte_rescate_id: reporte.id,
      })
      .returning();

    await db.insert(schema.evaluacionConductual).values({
      animal_id: animal.id,
      nivel_energia: 4,
      apto_con_perros: true,
      apto_con_gatos: true,
      apto_con_ninos: true,
      requiere_patio_cerrado: true,
      evaluador_id: users.evaluador.id,
    });

    const [p1, p2, p3] = await db
      .insert(schema.postulanteAdoptante)
      .values([
        {
          usuario_id: users.post1.id,
          ci_documento: '8881111-SC',
          fecha_nacimiento: '1994-01-10',
          ocupacion: 'Ingeniero',
          direccion_domicilio: 'Av. Busch #123',
          zona_ciudad: 'Equipetrol',
          telefono_contacto: '71000001',
          estado_postulante: EstadoPostulante.Activo,
        },
        {
          usuario_id: users.post2.id,
          ci_documento: '8882222-SC',
          fecha_nacimiento: '1992-05-15',
          ocupacion: 'Arquitecta',
          direccion_domicilio: 'Calle 4 #456',
          zona_ciudad: 'Urbarí',
          telefono_contacto: '71000002',
          estado_postulante: EstadoPostulante.Activo,
        },
        {
          usuario_id: users.post3.id,
          ci_documento: '8883333-SC',
          fecha_nacimiento: '1990-09-20',
          ocupacion: 'Médico',
          direccion_domicilio: 'Las Palmas #789',
          zona_ciudad: 'Las Palmas',
          telefono_contacto: '71000003',
          estado_postulante: EstadoPostulante.Activo,
        },
      ])
      .returning();

    // CP-03: postulante 1 envía cuestionario incompatible (sin cerramiento) -> Rechazada
    const solIncompatRes = await apiRequest('POST', '/solicitudes-adopcion', {
      token: post1Token,
      body: { animal_id: animal.id },
    });
    expect(solIncompatRes.status).toBe(201);
    const solIncompatId = String(
      (solIncompatRes.json as { id: string }).id,
    );

    const cp03Res = await apiRequest(
      'POST',
      `/solicitudes-adopcion/${solIncompatId}/cuestionario`,
      {
        token: post1Token,
        body: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: true,
          autorizacion_arrendador: true,
          tiene_cerramiento: false,
          hay_ninos_menores: false,
          horas_solo_al_dia: 2,
          presupuesto_mensual_estimado: 1000,
        },
      },
    );
    expect(cp03Res.status).toBe(200);
    const evalSol = cp03Res.json.solicitud as { estado_solicitud: string };
    expect(evalSol.estado_solicitud).toBe(EstadoSolicitudAdopcion.Rechazada);

    // CP-04: 3 solicitudes válidas en VisitaProgramada; aprobar #1 cancela #2 y #3
    const [solA, solB, solC] = await db
      .insert(schema.solicitudAdopcion)
      .values([
        {
          codigo_solicitud: 'SOL-2026-9101',
          animal_id: animal.id,
          postulante_id: p1.id,
          puntaje_idoneidad: 92,
          estado_solicitud: EstadoSolicitudAdopcion.VisitaProgramada,
        },
        {
          codigo_solicitud: 'SOL-2026-9102',
          animal_id: animal.id,
          postulante_id: p2.id,
          puntaje_idoneidad: 85,
          estado_solicitud: EstadoSolicitudAdopcion.VisitaProgramada,
        },
        {
          codigo_solicitud: 'SOL-2026-9103',
          animal_id: animal.id,
          postulante_id: p3.id,
          puntaje_idoneidad: 82,
          estado_solicitud: EstadoSolicitudAdopcion.VisitaProgramada,
        },
      ])
      .returning();

    const visitaRes = await apiRequest(
      'POST',
      `/solicitudes-adopcion/${solA.id}/visita-domiciliaria`,
      {
        token: evalToken,
        body: {
          fecha_programada: '2026-12-10T10:00:00.000Z',
          fecha_realizada: '2026-12-10T10:30:00.000Z',
          resultado_visita: 'Aprobada',
          hallazgos_entorno: 'Patio completamente cerrado y seguro',
        },
      },
    );
    expect(visitaRes.status).toBe(200);

    const cp04Res = await apiRequest(
      'POST',
      `/solicitudes-adopcion/${solA.id}/aprobar`,
      { token: evalToken },
    );
    expect(cp04Res.status).toBe(200);
    expect(cp04Res.json.solicitudes_canceladas_count).toBe(2);

    const [bAfter] = await db
      .select()
      .from(schema.solicitudAdopcion)
      .where(eq(schema.solicitudAdopcion.id, solB.id));
    const [cAfter] = await db
      .select()
      .from(schema.solicitudAdopcion)
      .where(eq(schema.solicitudAdopcion.id, solC.id));
    expect(bAfter.estado_solicitud).toBe(
      EstadoSolicitudAdopcion.CanceladaPorAdopcion,
    );
    expect(cAfter.estado_solicitud).toBe(
      EstadoSolicitudAdopcion.CanceladaPorAdopcion,
    );

    // Generar contrato + CP-08 (verificación QR pública sin PII)
    const contratoRes = await apiRequest(
      'POST',
      `/solicitudes-adopcion/${solA.id}/contrato`,
      {
        token: evalToken,
        body: {
          fecha_entrega_animal: '2026-10-01',
        },
      },
    );
    expect(contratoRes.status).toBe(201);
    const contrato = contratoRes.json.contrato as {
      id: string;
      hash_verificacion_qr: string;
    };

    const qrPublicRes = await apiRequest(
      'GET',
      `/contratos/verificar/${contrato.hash_verificacion_qr}`,
    );
    expect(qrPublicRes.status).toBe(200);
    expect(qrPublicRes.json.verificado).toBe(true);
    expect(qrPublicRes.json.codigo_unico_animal).toBe('SCZ-2026-9004');
    expect(qrPublicRes.json).not.toHaveProperty('ci_documento');
    expect(qrPublicRes.json).not.toHaveProperty('direccion_domicilio');
    expect(qrPublicRes.json).not.toHaveProperty('telefono_contacto');

    // CP-09: verificación de atraso en hito > 7 días genera AlertaRiesgoBienestar
    const atrasoRes = await apiRequest(
      'POST',
      '/seguimiento/hitos/verificar-atrasos',
      {
        token: coordToken,
        body: { fecha_referencia: '2026-11-10' },
      },
    );
    expect(atrasoRes.status).toBe(200);
    expect(Number(atrasoRes.json.alertas_creadas_count)).toBeGreaterThanOrEqual(
      1,
    );

    // Dashboard KPIs & Health
    const healthRes = await apiRequest('GET', '/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.json.database).toBe('up');

    const kpiRes = await apiRequest('GET', '/dashboard/kpis', {
      token: coordToken,
    });
    expect(kpiRes.status).toBe(200);
    expect(kpiRes.json.total_animales).toBe(1);
    expect(Number(kpiRes.json.alertas_abiertas_alta_critica)).toBeGreaterThanOrEqual(
      1,
    );
  });
});
