import 'reflect-metadata';
import { hash } from 'bcrypt';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  EspecieAnimal,
  EstadoAlertaBienestar,
  EstadoAnimal,
  EstadoAsignacionHogar,
  EstadoContratoAdopcion,
  EstadoProcedimientoEsterilizacion,
  EstadoReporteRescate,
  EstadoSolicitudAdopcion,
  EstadoSolicitudRelevo,
  MotivoRelevoHogar,
  OrigenAlertaBienestar,
  RolUsuario,
  SeveridadAlerta,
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

async function apiReq(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<{
  status: number;
  headers: Headers;
  text: string;
  json: Record<string, unknown>;
  buffer: Buffer;
}> {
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
  const arrayBuf = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const text = buffer.toString('utf8');
  let json: Record<string, unknown> = {};
  if (
    response.headers.get('content-type')?.includes('application/json') &&
    text
  ) {
    json = JSON.parse(text) as Record<string, unknown>;
  }
  return { status: response.status, headers: response.headers, text, json, buffer };
}

async function login(email: string, password = TEST_PASSWORD): Promise<string> {
  const res = await apiReq('POST', '/auth/login', { body: { email, password } });
  expect(res.status).toBe(200);
  return String(res.json.access_token);
}

describe('API E2E Extendida — Registro, Usuarios, Catálogos, Relevos, PDF, Alertas y H-02', () => {
  beforeAll(async () => {
    originalDatabaseUrl = process.env.DATABASE_URL;
    originalAuthSecret = process.env.AUTH_TOKEN_SECRET;
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.AUTH_TOKEN_SECRET = 'test-only-extended-secret-sgrh-scz-2026-32bytes';
    passwordHash = await hash(TEST_PASSWORD, 4);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api');
    await app.listen(0);
    baseUrl = `${await app.getUrl()}/api`;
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

  async function seedBase() {
    const inserted = await db
      .insert(schema.usuario)
      .values([
        {
          nombre_completo: 'Admin Ext',
          email: 'admin@ext.local',
          password_hash: passwordHash,
          rol: RolUsuario.AdministradorRefugio,
        },
        {
          nombre_completo: 'Coord Ext',
          email: 'coord@ext.local',
          password_hash: passwordHash,
          rol: RolUsuario.CoordinadorRescatesHogares,
        },
        {
          nombre_completo: 'Vet Ext',
          email: 'vet@ext.local',
          password_hash: passwordHash,
          rol: RolUsuario.MedicoVeterinarioAliado,
        },
        {
          nombre_completo: 'Eval Ext',
          email: 'eval@ext.local',
          password_hash: passwordHash,
          rol: RolUsuario.EvaluadorAdopciones,
        },
        {
          nombre_completo: 'Vol1 Ext',
          email: 'vol1@ext.local',
          password_hash: passwordHash,
          rol: RolUsuario.VoluntarioHogarTemporal,
        },
        {
          nombre_completo: 'Vol2 Ext',
          email: 'vol2@ext.local',
          password_hash: passwordHash,
          rol: RolUsuario.VoluntarioHogarTemporal,
        },
      ])
      .returning();

    const byEmail = new Map(inserted.map((u) => [u.email, u]));
    return {
      admin: byEmail.get('admin@ext.local')!,
      coord: byEmail.get('coord@ext.local')!,
      vet: byEmail.get('vet@ext.local')!,
      evaluador: byEmail.get('eval@ext.local')!,
      vol1: byEmail.get('vol1@ext.local')!,
      vol2: byEmail.get('vol2@ext.local')!,
    };
  }

  it('Auth register público + Usuarios CRUD + Catálogos (veterinarias y protocolos)', async () => {
    const { admin, coord } = await seedBase();
    const adminToken = await login('admin@ext.local');
    const coordToken = await login('coord@ext.local');

    // 1. Register público bloquea escalamiento de rol y menores de 21
    const roleEscalation = await apiReq('POST', '/auth/register', {
      body: {
        nombre_completo: 'Intento Escalacion',
        email: 'hacker@ext.local',
        password: 'StrongPassword1!',
        rol: RolUsuario.AdministradorRefugio,
        ci_documento: '1112223-SC',
        fecha_nacimiento: '1990-01-01',
        ocupacion: 'Test',
        direccion_domicilio: 'Av. Test',
        zona_ciudad: 'Equipetrol',
      },
    });
    expect(roleEscalation.status).toBe(422);

    const under21 = await apiReq('POST', '/auth/register', {
      body: {
        nombre_completo: 'Menor Edad',
        email: 'menor@ext.local',
        password: 'StrongPassword1!',
        ci_documento: '1112224-SC',
        fecha_nacimiento: '2012-05-01',
        ocupacion: 'Estudiante',
        direccion_domicilio: 'Calle 1',
        zona_ciudad: 'Urbarí',
      },
    });
    expect(under21.status).toBe(422);

    const regOk = await apiReq('POST', '/auth/register', {
      body: {
        nombre_completo: 'Postulante Nuevo',
        email: 'NEW@EXT.LOCAL',
        password: 'StrongPassword1!',
        ci_documento: '5556667-SC',
        fecha_nacimiento: '1995-03-10',
        ocupacion: 'Diseñadora',
        direccion_domicilio: 'Calle 2 #50',
        zona_ciudad: 'Equipetrol',
        telefono_contacto: '71234567',
      },
    });
    expect(regOk.status).toBe(201);
    const regUser = regOk.json.user as Record<string, unknown>;
    expect(regUser.rol).toBe(RolUsuario.PostulanteAdoptante);
    expect(regUser.email).toBe('new@ext.local');
    expect(regUser).not.toHaveProperty('password_hash');

    // 2. Usuarios CRUD solo AdministradorRefugio
    const coordDenied = await apiReq('GET', '/usuarios', { token: coordToken });
    expect(coordDenied.status).toBe(403);

    const createUser = await apiReq('POST', '/usuarios', {
      token: adminToken,
      body: {
        nombre_completo: 'Voluntario Nuevo',
        email: 'vol.nuevo@ext.local',
        password: 'StrongPassword1!',
        rol: RolUsuario.VoluntarioHogarTemporal,
      },
    });
    expect(createUser.status).toBe(201);
    expect(createUser.json).not.toHaveProperty('password_hash');

    const selfDeactivate = await apiReq('PATCH', `/usuarios/${admin.id}/estado`, {
      token: adminToken,
      body: { activo: false },
    });
    expect(selfDeactivate.status).toBe(422);

    const deactivateNew = await apiReq(
      'PATCH',
      `/usuarios/${String(createUser.json.id)}/estado`,
      { token: adminToken, body: { activo: false } },
    );
    expect(deactivateNew.status).toBe(200);
    expect(deactivateNew.json.activo).toBe(false);

    // 3. Catálogos (veterinarias y protocolos)
    const postToken = await login('new@ext.local', 'StrongPassword1!');
    const postWriteDenied = await apiReq('POST', '/veterinarias', {
      token: postToken,
      body: {
        nombre_clinica: 'Vet Prohibida',
        nit_registro: 'NIT-NO',
        direccion: 'No',
        telefono_emergencia: '000',
      },
    });
    expect(postWriteDenied.status).toBe(403);

    const vetCreated = await apiReq('POST', '/veterinarias', {
      token: coordToken,
      body: {
        nombre_clinica: 'Clínica Norte SCZ',
        nit_registro: 'NIT-EXT-9001',
        direccion: '4to Anillo Norte',
        telefono_emergencia: '33445566',
      },
    });
    expect(vetCreated.status).toBe(201);

    const vetUpdated = await apiReq(
      'PATCH',
      `/veterinarias/${String(vetCreated.json.id)}`,
      { token: coordToken, body: { convenio_activo: false } },
    );
    expect(vetUpdated.status).toBe(200);
    expect(vetUpdated.json.convenio_activo).toBe(false);

    const protoCreated = await apiReq('POST', '/protocolos-sanitarios', {
      token: coordToken,
      body: {
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Desparasitación Interna',
        tipo_requisito: TipoRequisitoSanitario.Desparasitacion,
        edad_minima_meses: 1,
        es_obligatorio_adopcion: true,
        orden_secuencia: 1,
      },
    });
    expect(protoCreated.status).toBe(201);

    const protoList = await apiReq(
      'GET',
      '/protocolos-sanitarios?especie=Perro',
      { token: postToken },
    );
    expect(protoList.status).toBe(200);
    expect((JSON.parse(protoList.text) as unknown[]).length).toBe(1);
    expect(coord.id).toBeTruthy();
  });

  it('Rescates estado + H-02 proyección/RBAC + Hogares CRUD, Bitácora GET y Reasignación atómica de Relevo', async () => {
    const { coord, vol1, vol2 } = await seedBase();
    const coordToken = await login('coord@ext.local');
    const vol1Token = await login('vol1@ext.local');

    // Crear postulante para probar H-02
    const regPost = await apiReq('POST', '/auth/register', {
      body: {
        nombre_completo: 'Postulante H02',
        email: 'h02@ext.local',
        password: 'StrongPassword1!',
        ci_documento: '9998887-SC',
        fecha_nacimiento: '1993-02-02',
        ocupacion: 'Contador',
        direccion_domicilio: 'Av. Banzer',
        zona_ciudad: 'Equipetrol',
      },
    });
    expect(regPost.status).toBe(201);
    const postToken = await login('h02@ext.local', 'StrongPassword1!');

    // Crear reporte Pendiente para probar PATCH /rescates/:id/estado
    const [reportePend] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte: 'REP-2026-8801',
        zona_ubicacion: 'Plan 3000',
        descripcion_situacion: 'Denuncia de prueba estado reporte',
        urgencia: UrgenciaRescate.Media,
        estado_reporte: EstadoReporteRescate.Pendiente,
        registrado_por_id: coord.id,
      })
      .returning();

    const aEnAtencion = await apiReq(
      'PATCH',
      `/rescates/${reportePend.id}/estado`,
      { token: coordToken, body: { estado_reporte: EstadoReporteRescate.EnAtencion } },
    );
    expect(aEnAtencion.status).toBe(200);
    expect(aEnAtencion.json.estado_reporte).toBe(EstadoReporteRescate.EnAtencion);

    const aCerrado = await apiReq(
      'PATCH',
      `/rescates/${reportePend.id}/estado`,
      {
        token: coordToken,
        body: { estado_reporte: EstadoReporteRescate.CerradoSinHallazgo },
      },
    );
    expect(aCerrado.status).toBe(200);

    const invalidoDesdeTerminal = await apiReq(
      'PATCH',
      `/rescates/${reportePend.id}/estado`,
      { token: coordToken, body: { estado_reporte: EstadoReporteRescate.EnAtencion } },
    );
    expect(invalidoDesdeTerminal.status).toBe(409);

    // Crear rescate con animal para H-02 y relevo
    const resRescate = await apiReq('POST', '/rescates', {
      token: coordToken,
      body: {
        zona_ubicacion: 'Equipetrol',
        descripcion_situacion: 'Cachorro en plaza',
        urgencia: UrgenciaRescate.Alta,
        nombre_temporal: 'Rocky',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Macho,
        edad_estimada_meses: 6,
        tamano: TamanoAnimal.Mediano,
      },
    });
    expect(resRescate.status).toBe(201);
    const animalId = String((resRescate.json.animal as { id: string }).id);

    // H-02: Postulante ve historial reducido (sin usuario_responsable_id ni motivo_cambio)
    const detailPost = await apiReq('GET', `/animales/${animalId}`, {
      token: postToken,
    });
    expect(detailPost.status).toBe(200);
    const histPost = detailPost.json.historial_estado_animal as Array<
      Record<string, unknown>
    >;
    expect(histPost.length).toBe(2);
    expect(histPost[0]).not.toHaveProperty('usuario_responsable_id');
    expect(histPost[0]).not.toHaveProperty('motivo_cambio');

    // H-02: Voluntario no puede listar solicitudes de adopción (403)
    const volListSol = await apiReq('GET', '/solicitudes-adopcion', {
      token: vol1Token,
    });
    expect(volListSol.status).toBe(403);

    // Crear 2 hogares temporales vía API (POST /hogares)
    const h1 = await apiReq('POST', '/hogares', {
      token: coordToken,
      body: {
        usuario_id: vol1.id,
        ci_documento: '4441111-SC',
        telefono_contacto: '71001111',
        zona_domicilio: 'Equipetrol',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        capacidad_maxima_total: 2,
        acepta_perros: true,
        acepta_gatos: false,
        acepta_cuarentena: true,
        acepta_cachorros: true,
      },
    });
    expect(h1.status).toBe(201);
    const h1Id = String((h1.json.hogar as { id: string }).id);

    const h2 = await apiReq('POST', '/hogares', {
      token: coordToken,
      body: {
        usuario_id: vol2.id,
        ci_documento: '4442222-SC',
        telefono_contacto: '71002222',
        zona_domicilio: 'Urbarí',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        capacidad_maxima_total: 3,
        acepta_perros: true,
        acepta_gatos: true,
        acepta_cuarentena: true,
        acepta_cachorros: true,
      },
    });
    expect(h2.status).toBe(201);
    const h2Id = String((h2.json.hogar as { id: string }).id);

    // Asignar animal al hogar 1
    const asig = await apiReq('POST', '/asignaciones-hogar', {
      token: coordToken,
      body: { animal_id: animalId, voluntario_hogar_id: h1Id },
    });
    expect(asig.status).toBe(201);
    const asigId = String((asig.json.asignacion as { id: string }).id);

    // PATCH capacidad < ocupados -> 422
    const capBad = await apiReq('PATCH', `/hogares/${h1Id}/capacidad`, {
      token: coordToken,
      body: { capacidad_maxima_total: 0 },
    });
    expect(capBad.status).toBe(422);

    // Registrar y listar bitácora (Voluntario 1)
    const bitCreate = await apiReq('POST', `/asignaciones-hogar/${asigId}/bitacora`, {
      token: vol1Token,
      body: {
        estado_animo: 'Tranquilo',
        apetito: 'Normal',
        observacion_diaria: 'Come bien y descansa',
      },
    });
    expect(bitCreate.status).toBe(201);

    const bitList = await apiReq('GET', `/asignaciones-hogar/${asigId}/bitacora`, {
      token: vol1Token,
    });
    expect(bitList.status).toBe(200);
    expect((JSON.parse(bitList.text) as unknown[]).length).toBe(1);

    const asigList = await apiReq('GET', '/asignaciones-hogar', {
      token: vol1Token,
    });
    expect(asigList.status).toBe(200);
    expect((JSON.parse(asigList.text) as unknown[]).length).toBe(1);

    // Solicitar relevo y reasignar atómicamente al hogar 2
    const relevo = await apiReq('POST', `/asignaciones-hogar/${asigId}/relevo`, {
      token: vol1Token,
      body: {
        fecha_limite_relevo: '2026-12-30T18:00:00.000Z',
        motivo_relevo: MotivoRelevoHogar.Viaje,
        detalle_motivo: 'Viaje laboral programado',
      },
    });
    expect(relevo.status).toBe(201);
    const relevoId = String(relevo.json.id);

    const relevosList = await apiReq('GET', '/relevos', { token: coordToken });
    expect(relevosList.status).toBe(200);
    expect((JSON.parse(relevosList.text) as unknown[]).length).toBe(1);

    const reasignar = await apiReq('POST', `/relevos/${relevoId}/reasignar`, {
      token: coordToken,
      body: { nuevo_voluntario_hogar_id: h2Id },
    });
    expect(reasignar.status).toBe(200);
    expect(
      (reasignar.json.relevo as { estado_solicitud: string }).estado_solicitud,
    ).toBe(EstadoSolicitudRelevo.Reasignado);
    expect(
      (reasignar.json.asignacion_anterior as { estado_asignacion: string })
        .estado_asignacion,
    ).toBe(EstadoAsignacionHogar.Relevada);

    const [cap1] = await db
      .select()
      .from(schema.capacidadHogar)
      .where(eq(schema.capacidadHogar.voluntario_hogar_id, h1Id));
    const [cap2] = await db
      .select()
      .from(schema.capacidadHogar)
      .where(eq(schema.capacidadHogar.voluntario_hogar_id, h2Id));
    expect(cap1.cupos_ocupados_actuales).toBe(0);
    expect(cap2.cupos_ocupados_actuales).toBe(1);
  });

  it('Adopciones retirar + Contratos PDF real (RF-12) + Alertas DenunciaExterna/IncumplimientoEsterilizacion/Resolver', async () => {
    const { coord, vet } = await seedBase();
    const coordToken = await login('coord@ext.local');
    const evalToken = await login('eval@ext.local');

    // Registrar postulante
    await apiReq('POST', '/auth/register', {
      body: {
        nombre_completo: 'Adoptante PDF',
        email: 'pdf@ext.local',
        password: 'StrongPassword1!',
        ci_documento: '6665554-SC',
        fecha_nacimiento: '1991-06-20',
        ocupacion: 'Abogada',
        direccion_domicilio: 'Av. Cristo Redentor #200',
        zona_ciudad: 'Sirari',
        telefono_contacto: '72009988',
      },
    });
    const postToken = await login('pdf@ext.local', 'StrongPassword1!');

    const [reporte] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte: 'REP-2026-8802',
        zona_ubicacion: 'Sirari',
        descripcion_situacion: 'Cachorro exento para PDF y esterilización vencida',
        urgencia: UrgenciaRescate.Media,
        estado_reporte: EstadoReporteRescate.Rescatado,
        registrado_por_id: coord.id,
      })
      .returning();

    const [animal] = await db
      .insert(schema.animalRescatado)
      .values({
        codigo_unico_animal: 'SCZ-2026-8802',
        nombre_temporal: 'Pelusa',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Hembra,
        edad_estimada_meses: 3,
        tamano: TamanoAnimal.Pequeno,
        estado_actual: EstadoAnimal.ListoParaAdopcion,
        reporte_rescate_id: reporte.id,
      })
      .returning();

    const [clinica] = await db
      .insert(schema.veterinariaAliada)
      .values({
        nombre_clinica: 'Vet PDF',
        nit_registro: 'NIT-PDF-001',
        direccion: 'Sirari',
        telefono_emergencia: '33009988',
      })
      .returning();

    // Registro de esterilización diferida ya vencida (2026-11-01)
    await db.insert(schema.registroEsterilizacion).values({
      animal_id: animal.id,
      veterinaria_id: clinica.id,
      veterinario_usuario_id: vet.id,
      estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
      motivo_exencion_temporal: 'Cachorro menor de 4 meses',
      fecha_compromiso_diferido: '2026-11-01',
    });

    // 1. Solicitud + retiro por postulante
    const solRetirar = await apiReq('POST', '/solicitudes-adopcion', {
      token: postToken,
      body: { animal_id: animal.id },
    });
    expect(solRetirar.status).toBe(201);
    const retirarRes = await apiReq(
      'POST',
      `/solicitudes-adopcion/${String(solRetirar.json.id)}/retirar`,
      { token: postToken, body: { motivo: 'Cambio de domicilio' } },
    );
    expect(retirarRes.status).toBe(200);
    expect(retirarRes.json.estado_solicitud).toBe(EstadoSolicitudAdopcion.Retirada);

    // 2. Contrato vigente + GET /contratos + GET /contratos/:id/pdf (%PDF-1.4)
    const [postRow] = await db.select().from(schema.postulanteAdoptante);
    await db
      .update(schema.animalRescatado)
      .set({ estado_actual: EstadoAnimal.EnProcesoAdopcion })
      .where(eq(schema.animalRescatado.id, animal.id));
    const [solAprobada] = await db
      .insert(schema.solicitudAdopcion)
      .values({
        codigo_solicitud: 'SOL-2026-8802',
        animal_id: animal.id,
        postulante_id: postRow.id,
        puntaje_idoneidad: 90,
        estado_solicitud: EstadoSolicitudAdopcion.Aprobada,
      })
      .returning();

    const contratoRes = await apiReq(
      'POST',
      `/solicitudes-adopcion/${solAprobada.id}/contrato`,
      { token: evalToken, body: { fecha_entrega_animal: '2026-10-01' } },
    );
    expect(contratoRes.status).toBe(201);
    const contrato = contratoRes.json.contrato as {
      id: string;
      estado_contrato: string;
    };
    expect(contrato.estado_contrato).toBe(EstadoContratoAdopcion.Vigente);

    const listContratos = await apiReq('GET', '/contratos', { token: postToken });
    expect(listContratos.status).toBe(200);
    expect((JSON.parse(listContratos.text) as unknown[]).length).toBe(1);

    const pdfRes = await apiReq('GET', `/contratos/${contrato.id}/pdf`, {
      token: postToken,
    });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get('content-type')).toContain('application/pdf');
    expect(pdfRes.buffer.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
    expect(pdfRes.buffer.toString('latin1')).toContain('%%EOF');
    expect(pdfRes.buffer.toString('latin1')).toContain('SCZ-2026-8802');

    // 3. Alerta DenunciaExterna + Resolución
    const denuncia = await apiReq('POST', '/seguimiento/alertas', {
      token: coordToken,
      body: {
        contrato_id: contrato.id,
        descripcion_externa: 'Reporte vecinal de falta de agua',
      },
    });
    expect(denuncia.status).toBe(201);
    const alerta = denuncia.json.alerta as {
      id: string;
      origen_alerta: string;
      severidad: string;
    };
    expect(alerta.origen_alerta).toBe(OrigenAlertaBienestar.DenunciaExterna);
    expect(alerta.severidad).toBe(SeveridadAlerta.Critica);
    expect(denuncia.json.habilitar_revocatoria).toBe(true);

    const sinResolucion = await apiReq(
      'PATCH',
      `/seguimiento/alertas/${alerta.id}/resolver`,
      { token: coordToken, body: { estado_alerta: EstadoAlertaBienestar.Resuelta } },
    );
    expect(sinResolucion.status).toBe(422);

    const resuelta = await apiReq(
      'PATCH',
      `/seguimiento/alertas/${alerta.id}/resolver`,
      {
        token: coordToken,
        body: {
          estado_alerta: EstadoAlertaBienestar.Resuelta,
          resolucion_tomada: 'Visita verificó bebedero limpio y animal sano',
        },
      },
    );
    expect(resuelta.status).toBe(200);
    expect(resuelta.json.estado_alerta).toBe(EstadoAlertaBienestar.Resuelta);

    // 4. Verificar esterilizaciones diferidas vencidas (IncumplimientoEsterilizacion)
    const verEst1 = await apiReq(
      'POST',
      '/seguimiento/verificar-esterilizaciones',
      { token: coordToken, body: { fecha_referencia: '2026-12-01' } },
    );
    expect(verEst1.status).toBe(200);
    expect(verEst1.json.alertas_creadas_count).toBe(1);

    // Idempotencia: segunda corrida no duplica alerta Abierta
    const verEst2 = await apiReq(
      'POST',
      '/seguimiento/verificar-esterilizaciones',
      { token: coordToken, body: { fecha_referencia: '2026-12-01' } },
    );
    expect(verEst2.status).toBe(200);
    expect(verEst2.json.alertas_creadas_count).toBe(0);
  });
});
