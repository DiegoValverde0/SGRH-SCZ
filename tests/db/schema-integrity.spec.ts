import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import {
  EspecieAnimal,
  EstadoAnimal,
  EstadoAsignacionHogar,
  EstadoContratoAdopcion,
  EstadoHabilitacionHogar,
  EstadoHitoSeguimiento,
  EstadoPostulante,
  EstadoProcedimientoEsterilizacion,
  EstadoReporteRescate,
  EstadoSolicitudAdopcion,
  RolUsuario,
  SexoAnimal,
  TamanoAnimal,
  TipoRequisitoSanitario,
  TipoVerificacionSeguimiento,
  TipoVivienda,
  UrgenciaRescate,
} from '@sgrh/domain';
import {
  TABLAS_PUBLICAS_SGRH,
  createTestDb,
  getPgConstraintName,
  getPgErrorCode,
  resetTestDatabase,
  schema,
} from '../helpers/db-test-client';

const { pool, db } = createTestDb();

async function expectPgError(
  operation: Promise<unknown>,
  expectedCode: string,
  expectedConstraint?: string,
): Promise<void> {
  let caught: unknown;
  try {
    await operation;
  } catch (err) {
    caught = err;
  }

  expect(caught).toBeDefined();
  expect(getPgErrorCode(caught)).toBe(expectedCode);
  if (expectedConstraint) {
    expect(getPgConstraintName(caught)).toBe(expectedConstraint);
  }
}

describe('Integridad relacional, CHECK, índices parciales y triggers (sgrh_scz_test)', () => {
  beforeEach(async () => {
    await resetTestDatabase(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  let reporteSecuencia = 0;

  async function crearUsuario(rol: RolUsuario, sufijo: string) {
    const [usuario] = await db
      .insert(schema.usuario)
      .values({
        nombre_completo: `Usuario ${rol} ${sufijo}`,
        email: `user.${sufijo}@sgrh.test`,
        password_hash: 'hash_seguro_prueba',
        rol,
      })
      .returning();
    return usuario;
  }

  async function crearReporteYAnimal(params: {
    registradoPorId: string;
    codigoUnicoAnimal?: string;
    codigoReporte?: string;
    estadoActual?: EstadoAnimal;
  }) {
    reporteSecuencia += 1;
    const [reporte] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte:
          params.codigoReporte ?? `REP-2026-${String(reporteSecuencia).padStart(4, '0')}`,
        zona_ubicacion: '3er Anillo Interno',
        descripcion_situacion: 'Rescate de prueba para integridad de esquema',
        urgencia: UrgenciaRescate.Media,
        estado_reporte: EstadoReporteRescate.Rescatado,
        registrado_por_id: params.registradoPorId,
      })
      .returning();

    const [animal] = await db
      .insert(schema.animalRescatado)
      .values({
        codigo_unico_animal: params.codigoUnicoAnimal ?? 'SCZ-2026-0001',
        nombre_temporal: 'Firulais',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Macho,
        edad_estimada_meses: 14,
        tamano: TamanoAnimal.Mediano,
        estado_actual: params.estadoActual ?? EstadoAnimal.EnTratamiento,
        reporte_rescate_id: reporte.id,
      })
      .returning();

    return { reporte, animal };
  }

  async function crearPostulante(sufijo: string, fechaNacimiento: string) {
    const usuario = await crearUsuario(RolUsuario.PostulanteAdoptante, `post-${sufijo}`);
    const [postulante] = await db
      .insert(schema.postulanteAdoptante)
      .values({
        usuario_id: usuario.id,
        ci_documento: `CI-${sufijo}`,
        fecha_nacimiento: fechaNacimiento,
        ocupacion: 'Docente',
        direccion_domicilio: 'Av. Banzer km 4',
        zona_ciudad: '4to Anillo Norte',
        estado_postulante: EstadoPostulante.Activo,
      })
      .returning();
    return postulante;
  }

  it('contiene exactamente las 25 tablas de negocio y seguridad en el esquema public', async () => {
    const { rows } = await pool.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name ASC;
    `);

    const tablasReales = rows.map((row) => row.table_name).sort();
    const tablasEsperadas = [...TABLAS_PUBLICAS_SGRH].sort();

    expect(tablasReales).toHaveLength(25);
    expect(tablasReales).toEqual(tablasEsperadas);
  });

  it('rechaza nivel_energia 0 y 6 en evaluacion_conductual (chk_evaluacion_nivel_energia)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'eval-cond',
    );
    const { animal } = await crearReporteYAnimal({ registradoPorId: coordinador.id });

    await expectPgError(
      db.insert(schema.evaluacionConductual).values({
        animal_id: animal.id,
        nivel_energia: 0,
        apto_con_perros: true,
        apto_con_gatos: true,
        apto_con_ninos: true,
        requiere_patio_cerrado: false,
        evaluador_id: coordinador.id,
      }),
      '23514',
      'chk_evaluacion_nivel_energia',
    );

    await expectPgError(
      db.insert(schema.evaluacionConductual).values({
        animal_id: animal.id,
        nivel_energia: 6,
        apto_con_perros: true,
        apto_con_gatos: true,
        apto_con_ninos: true,
        requiere_patio_cerrado: false,
        evaluador_id: coordinador.id,
      }),
      '23514',
      'chk_evaluacion_nivel_energia',
    );

    const [valida] = await db
      .insert(schema.evaluacionConductual)
      .values({
        animal_id: animal.id,
        nivel_energia: 3,
        apto_con_perros: true,
        apto_con_gatos: true,
        apto_con_ninos: true,
        requiere_patio_cerrado: false,
        evaluador_id: coordinador.id,
      })
      .returning();

    expect(valida.nivel_energia).toBe(3);
  });

  it('rechaza horas_solo_al_dia -1 y 25 en cuestionario_evaluacion (chk_cuestionario_horas_solo)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'cuest-horas',
    );
    const { animal } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      estadoActual: EstadoAnimal.ListoParaAdopcion,
    });
    const postulante = await crearPostulante('cuest', '1994-03-15');
    const [solicitud] = await db
      .insert(schema.solicitudAdopcion)
      .values({
        codigo_solicitud: 'SOL-2026-9001',
        animal_id: animal.id,
        postulante_id: postulante.id,
      })
      .returning();

    await expectPgError(
      db.insert(schema.cuestionarioEvaluacion).values({
        solicitud_id: solicitud.id,
        tipo_vivienda: TipoVivienda.Casa,
        es_vivienda_propia: true,
        tiene_cerramiento: true,
        hay_ninos_menores: false,
        horas_solo_al_dia: -1,
        presupuesto_mensual_estimado: '500.00',
      }),
      '23514',
      'chk_cuestionario_horas_solo',
    );

    await expectPgError(
      db.insert(schema.cuestionarioEvaluacion).values({
        solicitud_id: solicitud.id,
        tipo_vivienda: TipoVivienda.Casa,
        es_vivienda_propia: true,
        tiene_cerramiento: true,
        hay_ninos_menores: false,
        horas_solo_al_dia: 25,
        presupuesto_mensual_estimado: '500.00',
      }),
      '23514',
      'chk_cuestionario_horas_solo',
    );
  });

  it('rechaza postulante_adoptante menor de 21 años (chk_postulante_edad_minima_21)', async () => {
    const anioActual = new Date().getUTCFullYear();
    const fechaMenor = `${anioActual - 19}-01-01`;

    await expectPgError(
      crearPostulante('menor', fechaMenor),
      '23514',
      'chk_postulante_edad_minima_21',
    );

    const fechaMayor = `${anioActual - 25}-01-01`;
    const postulanteValido = await crearPostulante('mayor', fechaMayor);
    expect(postulanteValido.id).toBeTruthy();
  });

  it('rechaza formato inválido en animal_rescatado.codigo_unico_animal (chk_animal_codigo_formato)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'fmt-codigo',
    );
    const [reporte] = await db
      .insert(schema.reporteRescate)
      .values({
        codigo_reporte: 'REP-2026-9010',
        zona_ubicacion: 'Sirari',
        descripcion_situacion: 'Prueba formato código animal',
        urgencia: UrgenciaRescate.Baja,
        registrado_por_id: coordinador.id,
      })
      .returning();

    await expectPgError(
      db.insert(schema.animalRescatado).values({
        codigo_unico_animal: 'INVALIDO-001',
        nombre_temporal: 'Bobi',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Macho,
        edad_estimada_meses: 10,
        tamano: TamanoAnimal.Pequeno,
        reporte_rescate_id: reporte.id,
      }),
      '23514',
      'chk_animal_codigo_formato',
    );

    await expectPgError(
      db.insert(schema.animalRescatado).values({
        codigo_unico_animal: 'SCZ-26-0001',
        nombre_temporal: 'Bobi2',
        especie: EspecieAnimal.Perro,
        raza_mestizaje: 'Mestizo',
        sexo: SexoAnimal.Macho,
        edad_estimada_meses: 10,
        tamano: TamanoAnimal.Pequeno,
        reporte_rescate_id: reporte.id,
      }),
      '23514',
      'chk_animal_codigo_formato',
    );
  });

  it('impide 2 asignaciones Activa simultáneas para el mismo animal, pero permite 1 Finalizada y otra Activa (uq_asignacion_activa_por_animal)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'asig-uq',
    );
    const uVol1 = await crearUsuario(RolUsuario.VoluntarioHogarTemporal, 'vol1');
    const uVol2 = await crearUsuario(RolUsuario.VoluntarioHogarTemporal, 'vol2');

    const [vol1] = await db
      .insert(schema.voluntarioHogarPaso)
      .values({
        usuario_id: uVol1.id,
        ci_documento: 'CI-VOL-1',
        telefono_contacto: '70000001',
        zona_domicilio: 'Las Palmas',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
      })
      .returning();

    const [vol2] = await db
      .insert(schema.voluntarioHogarPaso)
      .values({
        usuario_id: uVol2.id,
        ci_documento: 'CI-VOL-2',
        telefono_contacto: '70000002',
        zona_domicilio: 'Hamacas',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
      })
      .returning();

    const { animal } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-3001',
    });

    const [asig1] = await db
      .insert(schema.asignacionHogarTemporal)
      .values({
        animal_id: animal.id,
        voluntario_hogar_id: vol1.id,
        estado_asignacion: EstadoAsignacionHogar.Activa,
      })
      .returning();

    await expectPgError(
      db.insert(schema.asignacionHogarTemporal).values({
        animal_id: animal.id,
        voluntario_hogar_id: vol2.id,
        estado_asignacion: EstadoAsignacionHogar.Activa,
      }),
      '23505',
      'uq_asignacion_activa_por_animal',
    );

    await db
      .update(schema.asignacionHogarTemporal)
      .set({
        estado_asignacion: EstadoAsignacionHogar.Finalizada,
        fecha_fin_real: new Date(),
      })
      .where(eq(schema.asignacionHogarTemporal.id, asig1.id));

    const [asig2] = await db
      .insert(schema.asignacionHogarTemporal)
      .values({
        animal_id: animal.id,
        voluntario_hogar_id: vol2.id,
        estado_asignacion: EstadoAsignacionHogar.Activa,
      })
      .returning();

    expect(asig2.estado_asignacion).toBe(EstadoAsignacionHogar.Activa);
  });

  it('impide solicitud activa duplicada por par (animal_id, postulante_id), pero permite reintento tras Rechazada (uq_solicitud_activa_animal_postulante)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'sol-uq',
    );
    const { animal } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-3002',
      estadoActual: EstadoAnimal.ListoParaAdopcion,
    });
    const postulante = await crearPostulante('sol-uq', '1991-06-10');

    const [sol1] = await db
      .insert(schema.solicitudAdopcion)
      .values({
        codigo_solicitud: 'SOL-2026-3001',
        animal_id: animal.id,
        postulante_id: postulante.id,
        estado_solicitud: EstadoSolicitudAdopcion.Recibida,
      })
      .returning();

    await expectPgError(
      db.insert(schema.solicitudAdopcion).values({
        codigo_solicitud: 'SOL-2026-3002',
        animal_id: animal.id,
        postulante_id: postulante.id,
        estado_solicitud: EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
      }),
      '23505',
      'uq_solicitud_activa_animal_postulante',
    );

    await db
      .update(schema.solicitudAdopcion)
      .set({
        estado_solicitud: EstadoSolicitudAdopcion.Rechazada,
        motivo_rechazo: 'Rechazo previo de prueba',
      })
      .where(eq(schema.solicitudAdopcion.id, sol1.id));

    const [solNueva] = await db
      .insert(schema.solicitudAdopcion)
      .values({
        codigo_solicitud: 'SOL-2026-3003',
        animal_id: animal.id,
        postulante_id: postulante.id,
        estado_solicitud: EstadoSolicitudAdopcion.Recibida,
      })
      .returning();

    expect(solNueva.estado_solicitud).toBe(EstadoSolicitudAdopcion.Recibida);
  });

  it('rechaza registro_esterilizacion ExentoPorEdad sin fecha_compromiso_diferido ni motivo_exencion_temporal (chk_esterilizacion_consistencia)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'est-coord',
    );
    const vet = await crearUsuario(RolUsuario.MedicoVeterinarioAliado, 'est-vet');
    const [veterinaria] = await db
      .insert(schema.veterinariaAliada)
      .values({
        nombre_clinica: 'Clínica Veterinaria Santa Cruz',
        nit_registro: 'NIT-10203040',
        direccion: 'Av. Busch #450',
        telefono_emergencia: '3334455',
      })
      .returning();
    const { animal } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-3003',
    });

    await expectPgError(
      db.insert(schema.registroEsterilizacion).values({
        animal_id: animal.id,
        veterinaria_id: veterinaria.id,
        veterinario_usuario_id: vet.id,
        estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        motivo_exencion_temporal: null,
        fecha_compromiso_diferido: null,
      }),
      '23514',
      'chk_esterilizacion_consistencia',
    );

    await expectPgError(
      db.insert(schema.registroEsterilizacion).values({
        animal_id: animal.id,
        veterinaria_id: veterinaria.id,
        veterinario_usuario_id: vet.id,
        estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        motivo_exencion_temporal: 'Cachorro de 2 meses',
        fecha_compromiso_diferido: null,
      }),
      '23514',
      'chk_esterilizacion_consistencia',
    );

    const [valido] = await db
      .insert(schema.registroEsterilizacion)
      .values({
        animal_id: animal.id,
        veterinaria_id: veterinaria.id,
        veterinario_usuario_id: vet.id,
        estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        motivo_exencion_temporal: 'Cachorro de 2 meses',
        fecha_compromiso_diferido: '2026-09-15',
      })
      .returning();

    expect(valido.estado_procedimiento).toBe(
      EstadoProcedimientoEsterilizacion.ExentoPorEdad,
    );
  });

  it('permite múltiples numero_microchip NULL en ficha_identificacion y rechaza duplicado no nulo', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'chip-coord',
    );
    const { animal: a1 } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-4001',
      codigoReporte: 'REP-2026-4001',
    });
    const { animal: a2 } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-4002',
      codigoReporte: 'REP-2026-4002',
    });

    const [f1, f2] = await db
      .insert(schema.fichaIdentificacion)
      .values([
        {
          animal_id: a1.id,
          color_pelaje: 'Negro',
          senas_particulares: 'Oreja izquierda doblada',
          peso_ingreso_kg: '12.50',
          numero_microchip: null,
          foto_principal_url: 'https://example.org/a1.jpg',
        },
        {
          animal_id: a2.id,
          color_pelaje: 'Blanco',
          senas_particulares: 'Cola corta',
          peso_ingreso_kg: '9.80',
          numero_microchip: null,
          foto_principal_url: 'https://example.org/a2.jpg',
        },
      ])
      .returning();

    await db
      .update(schema.fichaIdentificacion)
      .set({ numero_microchip: '900118000999888' })
      .where(eq(schema.fichaIdentificacion.id, f1.id));

    await expectPgError(
      db
        .update(schema.fichaIdentificacion)
        .set({ numero_microchip: '900118000999888' })
        .where(eq(schema.fichaIdentificacion.id, f2.id)),
      '23505',
    );
  });

  it('rechaza numero_hito = 4 (chk_calendario_numero_hito) y duplicado (contrato_id, numero_hito) en calendario_seguimiento', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'cal-coord',
    );
    const { animal } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-5001',
      estadoActual: EstadoAnimal.Adoptado,
    });
    const postulante = await crearPostulante('cal', '1990-02-20');
    const [solicitud] = await db
      .insert(schema.solicitudAdopcion)
      .values({
        codigo_solicitud: 'SOL-2026-5001',
        animal_id: animal.id,
        postulante_id: postulante.id,
        estado_solicitud: EstadoSolicitudAdopcion.ContratoFirmado,
      })
      .returning();
    const [contrato] = await db
      .insert(schema.contratoAdopcionResponsable)
      .values({
        solicitud_id: solicitud.id,
        numero_contrato: 'CTR-2026-5001',
        hash_verificacion_qr: 'hash-qr-5001',
        fecha_firma: new Date('2026-04-01T10:00:00.000Z'),
        fecha_entrega_animal: '2026-04-02',
        estado_contrato: EstadoContratoAdopcion.Vigente,
      })
      .returning();

    await expectPgError(
      db.insert(schema.calendarioSeguimiento).values({
        contrato_id: contrato.id,
        numero_hito: 4,
        tipo_verificacion: TipoVerificacionSeguimiento.VisitaPresencial,
        fecha_programada: '2026-05-02',
        fecha_limite_tolerancia: '2026-05-09',
        estado_hito: EstadoHitoSeguimiento.Pendiente,
      }),
      '23514',
      'chk_calendario_numero_hito',
    );

    await db.insert(schema.calendarioSeguimiento).values({
      contrato_id: contrato.id,
      numero_hito: 1,
      tipo_verificacion: TipoVerificacionSeguimiento.VisitaPresencial,
      fecha_programada: '2026-05-02',
      fecha_limite_tolerancia: '2026-05-09',
      estado_hito: EstadoHitoSeguimiento.Pendiente,
    });

    await expectPgError(
      db.insert(schema.calendarioSeguimiento).values({
        contrato_id: contrato.id,
        numero_hito: 1,
        tipo_verificacion: TipoVerificacionSeguimiento.Videollamada,
        fecha_programada: '2026-05-02',
        fecha_limite_tolerancia: '2026-05-09',
        estado_hito: EstadoHitoSeguimiento.Pendiente,
      }),
      '23505',
    );
  });

  it('bloquea UPDATE y DELETE en historial_estado_animal mediante trigger append-only (RF-03, SQLSTATE 55000)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'hist-coord',
    );
    const { animal } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-6001',
    });

    const [historial] = await db
      .insert(schema.historialEstadoAnimal)
      .values({
        animal_id: animal.id,
        estado_anterior: EstadoAnimal.Reportado,
        estado_nuevo: EstadoAnimal.EnCuarentena,
        motivo_cambio: 'Ingreso inicial tras rescate en campo',
        usuario_responsable_id: coordinador.id,
      })
      .returning();

    await expectPgError(
      db
        .update(schema.historialEstadoAnimal)
        .set({ motivo_cambio: 'Motivo alterado ilícitamente' })
        .where(eq(schema.historialEstadoAnimal.id, historial.id)),
      '55000',
    );

    await expectPgError(
      db
        .delete(schema.historialEstadoAnimal)
        .where(eq(schema.historialEstadoAnimal.id, historial.id)),
      '55000',
    );

    const [persistido] = await db
      .select()
      .from(schema.historialEstadoAnimal)
      .where(eq(schema.historialEstadoAnimal.id, historial.id));

    expect(persistido?.motivo_cambio).toBe('Ingreso inicial tras rescate en campo');
  });

  it('bloquea DELETE físico en animal_rescatado, aplicacion_vacuna_tratamiento y contrato_adopcion_responsable (RNF-04, SQLSTATE 23001)', async () => {
    const coordinador = await crearUsuario(
      RolUsuario.CoordinadorRescatesHogares,
      'rnf04-coord',
    );
    const vet = await crearUsuario(RolUsuario.MedicoVeterinarioAliado, 'rnf04-vet');

    const { animal } = await crearReporteYAnimal({
      registradoPorId: coordinador.id,
      codigoUnicoAnimal: 'SCZ-2026-7001',
      estadoActual: EstadoAnimal.Adoptado,
    });

    const [veterinaria] = await db
      .insert(schema.veterinariaAliada)
      .values({
        nombre_clinica: 'Vet Aliada RNF04',
        nit_registro: 'NIT-70017001',
        direccion: '2do Anillo Norte #12',
        telefono_emergencia: '77788899',
      })
      .returning();

    const [protocolo] = await db
      .insert(schema.protocoloSanitarioEspecie)
      .values({
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Vacuna Séxtuple Canina',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 2,
        es_obligatorio_adopcion: true,
        orden_secuencia: 1,
      })
      .returning();

    const [aplicacion] = await db
      .insert(schema.aplicacionVacunaTratamiento)
      .values({
        animal_id: animal.id,
        protocolo_id: protocolo.id,
        veterinaria_id: veterinaria.id,
        veterinario_usuario_id: vet.id,
        fecha_aplicacion: new Date('2026-03-10T10:00:00.000Z'),
        lote_producto: 'LOTE-VAC-01',
      })
      .returning();

    const postulante = await crearPostulante('rnf04', '1988-11-05');
    const [solicitud] = await db
      .insert(schema.solicitudAdopcion)
      .values({
        codigo_solicitud: 'SOL-2026-7001',
        animal_id: animal.id,
        postulante_id: postulante.id,
        estado_solicitud: EstadoSolicitudAdopcion.ContratoFirmado,
      })
      .returning();

    const [contrato] = await db
      .insert(schema.contratoAdopcionResponsable)
      .values({
        solicitud_id: solicitud.id,
        numero_contrato: 'CTR-2026-7001',
        hash_verificacion_qr: 'hash-qr-7001',
        fecha_firma: new Date('2026-03-20T15:00:00.000Z'),
        fecha_entrega_animal: '2026-03-21',
        estado_contrato: EstadoContratoAdopcion.Vigente,
      })
      .returning();

    await expectPgError(
      db
        .delete(schema.contratoAdopcionResponsable)
        .where(eq(schema.contratoAdopcionResponsable.id, contrato.id)),
      '23001',
    );

    await expectPgError(
      db
        .delete(schema.aplicacionVacunaTratamiento)
        .where(eq(schema.aplicacionVacunaTratamiento.id, aplicacion.id)),
      '23001',
    );

    await expectPgError(
      db
        .delete(schema.animalRescatado)
        .where(eq(schema.animalRescatado.id, animal.id)),
      '23001',
    );

    const [contratoPersistido] = await db
      .select()
      .from(schema.contratoAdopcionResponsable)
      .where(eq(schema.contratoAdopcionResponsable.id, contrato.id));
    const [aplicacionPersistida] = await db
      .select()
      .from(schema.aplicacionVacunaTratamiento)
      .where(eq(schema.aplicacionVacunaTratamiento.id, aplicacion.id));
    const [animalPersistido] = await db
      .select()
      .from(schema.animalRescatado)
      .where(eq(schema.animalRescatado.id, animal.id));

    expect(contratoPersistido).toBeDefined();
    expect(aplicacionPersistida).toBeDefined();
    expect(animalPersistido).toBeDefined();
  });
});
