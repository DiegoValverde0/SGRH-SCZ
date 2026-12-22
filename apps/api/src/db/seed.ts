import { createHash } from 'node:crypto';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { hash } from 'bcrypt';
import { and, count, eq, isNull } from 'drizzle-orm';
import {
  CalificacionGeneralVisita,
  CausalRevocatoria,
  CondicionFisicaPostAdopcion,
  EspecieAnimal,
  EstadoAlertaBienestar,
  EstadoAnimal,
  EstadoAnimoAnimal,
  EstadoAsignacionHogar,
  EstadoContratoAdopcion,
  EstadoEntornoPostAdopcion,
  EstadoExpedienteRevocatoria,
  EstadoHabilitacionHogar,
  EstadoHitoSeguimiento,
  EstadoPostulante,
  EstadoProcedimientoEsterilizacion,
  EstadoReporteRescate,
  EstadoSolicitudAdopcion,
  EstadoSolicitudRelevo,
  MotivoRelevoHogar,
  NivelApetito,
  OrigenAlertaBienestar,
  ResultadoVisitaDomiciliaria,
  RolUsuario,
  SeveridadAlerta,
  SexoAnimal,
  TamanoAnimal,
  TipoCalendarioHitos,
  TipoRequisitoSanitario,
  TipoVivienda,
  UrgenciaRescate,
  ZONAS_SANTA_CRUZ,
  assertTransicionAnimal,
  createDefaultCalendarioHitosContext,
  evaluarCompatibilidadAdopcion,
  type ZonaSantaCruz,
} from '@sgrh/domain';
import { createDb, type Database } from './index';
import {
  alertaRiesgoBienestar,
  altaMedicaAdopcion,
  animalRescatado,
  aplicacionVacunaTratamiento,
  asignacionHogarTemporal,
  bitacoraCuidadoHogar,
  calendarioSeguimiento,
  capacidadHogar,
  contratoAdopcionResponsable,
  cuestionarioEvaluacion,
  evaluacionConductual,
  expedienteRevocatoriaRescate,
  fichaIdentificacion,
  historialEstadoAnimal,
  postulanteAdoptante,
  protocoloSanitarioEspecie,
  registroEsterilizacion,
  reporteRescate,
  reporteVisitaPostAdopcion,
  solicitudAdopcion,
  solicitudRelevoHogar,
  usuario,
  veterinariaAliada,
  visitaDomiciliariaPrevia,
  voluntarioHogarPaso,
} from './schema';

dotenv.config({
  path: path.resolve(__dirname, '../../../../.env'),
  override: false,
});

function obtenerZonaScz(zona: ZonaSantaCruz): string {
  const encontrada = ZONAS_SANTA_CRUZ.find((item) => item === zona);
  if (!encontrada) {
    throw new Error(`Zona de Santa Cruz no catalogada: ${zona}`);
  }
  return encontrada;
}

function hashQrDeterminista(numeroContrato: string): string {
  return createHash('sha256')
    .update(`SGRH-SCZ-SEED-QR:${numeroContrato}`)
    .digest('hex');
}

function isoDate(value: string): Date {
  return new Date(value);
}

const RUTA_ESTADOS_ANIMAL: Record<EstadoAnimal, readonly EstadoAnimal[]> = {
  [EstadoAnimal.Reportado]: [EstadoAnimal.Reportado],
  [EstadoAnimal.EnCuarentena]: [
    EstadoAnimal.Reportado,
    EstadoAnimal.EnCuarentena,
  ],
  [EstadoAnimal.EnTratamiento]: [
    EstadoAnimal.Reportado,
    EstadoAnimal.EnCuarentena,
    EstadoAnimal.EnTratamiento,
  ],
  [EstadoAnimal.ListoParaAdopcion]: [
    EstadoAnimal.Reportado,
    EstadoAnimal.EnCuarentena,
    EstadoAnimal.EnTratamiento,
    EstadoAnimal.ListoParaAdopcion,
  ],
  [EstadoAnimal.EnProcesoAdopcion]: [
    EstadoAnimal.Reportado,
    EstadoAnimal.EnCuarentena,
    EstadoAnimal.EnTratamiento,
    EstadoAnimal.ListoParaAdopcion,
    EstadoAnimal.EnProcesoAdopcion,
  ],
  [EstadoAnimal.Adoptado]: [
    EstadoAnimal.Reportado,
    EstadoAnimal.EnCuarentena,
    EstadoAnimal.EnTratamiento,
    EstadoAnimal.ListoParaAdopcion,
    EstadoAnimal.EnProcesoAdopcion,
    EstadoAnimal.Adoptado,
  ],
  [EstadoAnimal.CerradoExitoso]: [
    EstadoAnimal.Reportado,
    EstadoAnimal.EnCuarentena,
    EstadoAnimal.EnTratamiento,
    EstadoAnimal.ListoParaAdopcion,
    EstadoAnimal.EnProcesoAdopcion,
    EstadoAnimal.Adoptado,
    EstadoAnimal.CerradoExitoso,
  ],
};

async function registrarHistorialSiNoExiste(
  db: Database,
  params: {
    animalId: string;
    estadoAnterior: EstadoAnimal | null;
    estadoNuevo: EstadoAnimal;
    motivoCambio: string;
    usuarioResponsableId: string;
    fechaCambio: Date;
  },
): Promise<boolean> {
  if (params.estadoAnterior !== null) {
    assertTransicionAnimal(params.estadoAnterior, params.estadoNuevo);
  }

  const condicionAnterior =
    params.estadoAnterior === null
      ? isNull(historialEstadoAnimal.estado_anterior)
      : eq(historialEstadoAnimal.estado_anterior, params.estadoAnterior);

  const existente = await db
    .select({ id: historialEstadoAnimal.id })
    .from(historialEstadoAnimal)
    .where(
      and(
        eq(historialEstadoAnimal.animal_id, params.animalId),
        condicionAnterior,
        eq(historialEstadoAnimal.estado_nuevo, params.estadoNuevo),
      ),
    )
    .limit(1);

  if (existente.length > 0) {
    return false;
  }

  // Tabla append-only: solo INSERT, nunca UPDATE ni DELETE.
  await db.insert(historialEstadoAnimal).values({
    animal_id: params.animalId,
    estado_anterior: params.estadoAnterior,
    estado_nuevo: params.estadoNuevo,
    motivo_cambio: params.motivoCambio,
    usuario_responsable_id: params.usuarioResponsableId,
    fecha_cambio: params.fechaCambio,
  });

  return true;
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL no está definida en el entorno.');
  }

  const { pool, db } = createDb(databaseUrl);

  try {
    const rawPassword = process.env.SEED_DEFAULT_PASSWORD;
    if (!rawPassword && process.env.NODE_ENV === 'production') {
      throw new Error(
        'SEED_DEFAULT_PASSWORD es obligatorio cuando NODE_ENV=production.',
      );
    }
    const defaultPassword = rawPassword ?? 'SgrhScz2026!';
    const passwordHash = await hash(defaultPassword, 10);

    // =========================================================================
    // 1. USUARIOS (18 usuarios cubriendo los 6 roles RBAC; conserva los 7 base)
    // =========================================================================
    const usuariosSeed: ReadonlyArray<{
      email: string;
      nombre_completo: string;
      rol: RolUsuario;
    }> = [
      // 7 correos base obligatorios
      {
        email: 'admin@sgrh-scz.org',
        nombre_completo: 'Carlos Mendoza Rojas',
        rol: RolUsuario.AdministradorRefugio,
      },
      {
        email: 'coordinador@sgrh-scz.org',
        nombre_completo: 'Mariela Justiniano Ortiz',
        rol: RolUsuario.CoordinadorRescatesHogares,
      },
      {
        email: 'veterinario@sgrh-scz.org',
        nombre_completo: 'Dr. Rodrigo Salvatierra Paz',
        rol: RolUsuario.MedicoVeterinarioAliado,
      },
      {
        email: 'evaluador@sgrh-scz.org',
        nombre_completo: 'Lucía Suárez Roca',
        rol: RolUsuario.EvaluadorAdopciones,
      },
      {
        email: 'voluntario@sgrh-scz.org',
        nombre_completo: 'Andrea Céspedes Chávez',
        rol: RolUsuario.VoluntarioHogarTemporal,
      },
      {
        email: 'voluntario2@sgrh-scz.org',
        nombre_completo: 'Diego Vaca Díez',
        rol: RolUsuario.VoluntarioHogarTemporal,
      },
      {
        email: 'postulante@sgrh-scz.org',
        nombre_completo: 'Fernanda Gutiérrez Ribera',
        rol: RolUsuario.PostulanteAdoptante,
      },
      // Personal operativo adicional
      {
        email: 'coordinador2@sgrh-scz.org',
        nombre_completo: 'Jorge Luis Aponte Melgar',
        rol: RolUsuario.CoordinadorRescatesHogares,
      },
      {
        email: 'veterinario2@sgrh-scz.org',
        nombre_completo: 'Dra. Paola Andrea Antelo Cruz',
        rol: RolUsuario.MedicoVeterinarioAliado,
      },
      // 4 voluntarios adicionales (6 hogares temporales en total)
      {
        email: 'voluntario3@sgrh-scz.org',
        nombre_completo: 'Valeria Saucedo Paniagua',
        rol: RolUsuario.VoluntarioHogarTemporal,
      },
      {
        email: 'voluntario4@sgrh-scz.org',
        nombre_completo: 'Martín Hurtado Landívar',
        rol: RolUsuario.VoluntarioHogarTemporal,
      },
      {
        email: 'voluntario5@sgrh-scz.org',
        nombre_completo: 'Sofía Parada Añez',
        rol: RolUsuario.VoluntarioHogarTemporal,
      },
      {
        email: 'voluntario6@sgrh-scz.org',
        nombre_completo: 'Ricardo Banzer Cuéllar',
        rol: RolUsuario.VoluntarioHogarTemporal,
      },
      // 5 postulantes adicionales (6 postulantes en total)
      {
        email: 'postulante2@sgrh-scz.org',
        nombre_completo: 'Alejandro Moreno Siles',
        rol: RolUsuario.PostulanteAdoptante,
      },
      {
        email: 'postulante3@sgrh-scz.org',
        nombre_completo: 'Camila Roca Méndez',
        rol: RolUsuario.PostulanteAdoptante,
      },
      {
        email: 'postulante4@sgrh-scz.org',
        nombre_completo: 'Sebastián Rojas Velasco',
        rol: RolUsuario.PostulanteAdoptante,
      },
      {
        email: 'postulante5@sgrh-scz.org',
        nombre_completo: 'Natalia Pinto Dorado',
        rol: RolUsuario.PostulanteAdoptante,
      },
      {
        email: 'postulante6@sgrh-scz.org',
        nombre_completo: 'Gabriel Torrico Peña',
        rol: RolUsuario.PostulanteAdoptante,
      },
    ];

    const usuariosMap = new Map<
      string,
      { id: string; email: string; rol: RolUsuario }
    >();

    for (const item of usuariosSeed) {
      const [row] = await db
        .insert(usuario)
        .values({
          email: item.email,
          nombre_completo: item.nombre_completo,
          rol: item.rol,
          activo: true,
          password_hash: passwordHash,
        })
        .onConflictDoUpdate({
          target: usuario.email,
          set: {
            nombre_completo: item.nombre_completo,
            rol: item.rol,
            activo: true,
            password_hash: passwordHash,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: usuario.id, email: usuario.email, rol: usuario.rol });

      usuariosMap.set(row.email, row);
    }

    const coordinador = usuariosMap.get('coordinador@sgrh-scz.org')!;
    const coordinador2 = usuariosMap.get('coordinador2@sgrh-scz.org')!;
    const veterinario1 = usuariosMap.get('veterinario@sgrh-scz.org')!;
    const veterinario2 = usuariosMap.get('veterinario2@sgrh-scz.org')!;
    const evaluador = usuariosMap.get('evaluador@sgrh-scz.org')!;

    // =========================================================================
    // 2. VETERINARIAS ALIADAS (5 clínicas realistas en SCZ)
    // =========================================================================
    const veterinariasSeed = [
      {
        nit_registro: 'NIT-SCZ-10203040',
        nombre_clinica: 'Clínica Veterinaria Equipetrol',
        direccion: 'Av. San Martín #450, Equipetrol, Santa Cruz de la Sierra',
        telefono_emergencia: '+591 3 3421100',
        convenio_activo: true,
      },
      {
        nit_registro: 'NIT-SCZ-50607080',
        nombre_clinica: 'Hospital Veterinario 4to Anillo',
        direccion: '4to Anillo Esq. Av. Banzer #2180, Santa Cruz de la Sierra',
        telefono_emergencia: '+591 3 3448899',
        convenio_activo: true,
      },
      {
        nit_registro: 'NIT-SCZ-60708090',
        nombre_clinica: 'Clínica Veterinaria Las Palmas',
        direccion: 'Av. Roca y Coronado #890, Las Palmas, Santa Cruz de la Sierra',
        telefono_emergencia: '+591 3 3512240',
        convenio_activo: true,
      },
      {
        nit_registro: 'NIT-SCZ-70809010',
        nombre_clinica: 'Centro Veterinario Urubó',
        direccion: 'Av. Principal Urubó Km 2.5, Urubó, Santa Cruz de la Sierra',
        telefono_emergencia: '+591 3 3884410',
        convenio_activo: true,
      },
      {
        nit_registro: 'NIT-SCZ-80901020',
        nombre_clinica: 'Veterinaria Solidaria Plan 3000',
        direccion: 'Av. Che Guevara #1420, Plan 3000, Santa Cruz de la Sierra',
        telefono_emergencia: '+591 3 3627780',
        convenio_activo: false,
      },
    ];

    const veterinariasMap = new Map<string, string>();
    for (const vet of veterinariasSeed) {
      const [row] = await db
        .insert(veterinariaAliada)
        .values(vet)
        .onConflictDoUpdate({
          target: veterinariaAliada.nit_registro,
          set: {
            nombre_clinica: vet.nombre_clinica,
            direccion: vet.direccion,
            telefono_emergencia: vet.telefono_emergencia,
            convenio_activo: vet.convenio_activo,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: veterinariaAliada.id, nit: veterinariaAliada.nit_registro });
      veterinariasMap.set(row.nit, row.id);
    }

    const vetEquipetrolId = veterinariasMap.get('NIT-SCZ-10203040')!;
    const vet4toAnilloId = veterinariasMap.get('NIT-SCZ-50607080')!;
    const vetLasPalmasId = veterinariasMap.get('NIT-SCZ-60708090')!;
    const vetUruboId = veterinariasMap.get('NIT-SCZ-70809010')!;

    // =========================================================================
    // 3. PROTOCOLOS SANITARIOS POR ESPECIE (conserva los 11 exactos)
    // =========================================================================
    const protocolosSeed: ReadonlyArray<{
      especie: EspecieAnimal;
      nombre_requisito: string;
      tipo_requisito: TipoRequisitoSanitario;
      edad_minima_meses: number;
      es_obligatorio_adopcion: boolean;
      orden_secuencia: number;
    }> = [
      {
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Desparasitación interna y externa',
        tipo_requisito: TipoRequisitoSanitario.Desparasitacion,
        edad_minima_meses: 1,
        es_obligatorio_adopcion: true,
        orden_secuencia: 1,
      },
      {
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Vacuna Séxtuple / Polivalente (Dosis 1)',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 2,
        es_obligatorio_adopcion: true,
        orden_secuencia: 2,
      },
      {
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Refuerzo Polivalente',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 3,
        es_obligatorio_adopcion: true,
        orden_secuencia: 3,
      },
      {
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Vacuna Antirrábica',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 4,
        es_obligatorio_adopcion: true,
        orden_secuencia: 4,
      },
      {
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Examen clínico general',
        tipo_requisito: TipoRequisitoSanitario.ExamenClinico,
        edad_minima_meses: 0,
        es_obligatorio_adopcion: true,
        orden_secuencia: 5,
      },
      {
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Esterilización quirúrgica',
        tipo_requisito: TipoRequisitoSanitario.Esterilizacion,
        edad_minima_meses: 6,
        es_obligatorio_adopcion: true,
        orden_secuencia: 6,
      },
      {
        especie: EspecieAnimal.Gato,
        nombre_requisito: 'Desparasitación interna y externa',
        tipo_requisito: TipoRequisitoSanitario.Desparasitacion,
        edad_minima_meses: 1,
        es_obligatorio_adopcion: true,
        orden_secuencia: 1,
      },
      {
        especie: EspecieAnimal.Gato,
        nombre_requisito: 'Vacuna Triple Felina',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 2,
        es_obligatorio_adopcion: true,
        orden_secuencia: 2,
      },
      {
        especie: EspecieAnimal.Gato,
        nombre_requisito: 'Vacuna Antirrábica',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 4,
        es_obligatorio_adopcion: true,
        orden_secuencia: 3,
      },
      {
        especie: EspecieAnimal.Gato,
        nombre_requisito: 'Examen clínico general',
        tipo_requisito: TipoRequisitoSanitario.ExamenClinico,
        edad_minima_meses: 0,
        es_obligatorio_adopcion: true,
        orden_secuencia: 4,
      },
      {
        especie: EspecieAnimal.Gato,
        nombre_requisito: 'Esterilización quirúrgica',
        tipo_requisito: TipoRequisitoSanitario.Esterilizacion,
        edad_minima_meses: 5,
        es_obligatorio_adopcion: true,
        orden_secuencia: 5,
      },
    ];

    const protocolosPorEspecie = new Map<
      EspecieAnimal,
      Array<{
        id: string;
        nombre_requisito: string;
        tipo_requisito: TipoRequisitoSanitario;
        orden_secuencia: number;
      }>
    >([
      [EspecieAnimal.Perro, []],
      [EspecieAnimal.Gato, []],
    ]);

    for (const protocolo of protocolosSeed) {
      const [row] = await db
        .insert(protocoloSanitarioEspecie)
        .values(protocolo)
        .onConflictDoUpdate({
          target: [
            protocoloSanitarioEspecie.especie,
            protocoloSanitarioEspecie.nombre_requisito,
          ],
          set: {
            tipo_requisito: protocolo.tipo_requisito,
            edad_minima_meses: protocolo.edad_minima_meses,
            es_obligatorio_adopcion: protocolo.es_obligatorio_adopcion,
            orden_secuencia: protocolo.orden_secuencia,
            actualizado_en: new Date(),
          },
        })
        .returning({
          id: protocoloSanitarioEspecie.id,
          especie: protocoloSanitarioEspecie.especie,
          nombre_requisito: protocoloSanitarioEspecie.nombre_requisito,
          tipo_requisito: protocoloSanitarioEspecie.tipo_requisito,
          orden_secuencia: protocoloSanitarioEspecie.orden_secuencia,
        });

      protocolosPorEspecie.get(row.especie)!.push({
        id: row.id,
        nombre_requisito: row.nombre_requisito,
        tipo_requisito: row.tipo_requisito,
        orden_secuencia: row.orden_secuencia,
      });
    }

    // =========================================================================
    // 4. HOGARES TEMPORALES Y CAPACIDAD_HOGAR (6 hogares con estados variados)
    // =========================================================================
    const hogaresSeed: ReadonlyArray<{
      key: string;
      email: string;
      ci_documento: string;
      telefono_contacto: string;
      zona: ZonaSantaCruz;
      tipo_vivienda: TipoVivienda;
      tiene_patio_cerrado: boolean;
      estado_habilitacion: EstadoHabilitacionHogar;
      capacidad_maxima_total: number;
      acepta_perros: boolean;
      acepta_gatos: boolean;
      acepta_cuarentena: boolean;
      acepta_cachorros: boolean;
    }> = [
      {
        key: 'hogar1',
        email: 'voluntario@sgrh-scz.org',
        ci_documento: '6234891-SC',
        telefono_contacto: '+591 71023456',
        zona: 'Equipetrol',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
        capacidad_maxima_total: 3,
        acepta_perros: true,
        acepta_gatos: false,
        acepta_cuarentena: true,
        acepta_cachorros: true,
      },
      {
        key: 'hogar2',
        email: 'voluntario2@sgrh-scz.org',
        ci_documento: '8912345-SC',
        telefono_contacto: '+591 72198765',
        zona: 'Urbarí',
        tipo_vivienda: TipoVivienda.Departamento,
        tiene_patio_cerrado: false,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
        capacidad_maxima_total: 2,
        acepta_perros: true,
        acepta_gatos: true,
        acepta_cuarentena: false,
        acepta_cachorros: true,
      },
      {
        key: 'hogar3',
        email: 'voluntario3@sgrh-scz.org',
        ci_documento: '7456120-SC',
        telefono_contacto: '+591 73154090',
        zona: 'Las Palmas',
        tipo_vivienda: TipoVivienda.Quinta,
        tiene_patio_cerrado: true,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
        capacidad_maxima_total: 4,
        acepta_perros: true,
        acepta_gatos: true,
        acepta_cuarentena: true,
        acepta_cachorros: true,
      },
      {
        key: 'hogar4',
        email: 'voluntario4@sgrh-scz.org',
        ci_documento: '5621349-SC',
        telefono_contacto: '+591 74088211',
        zona: 'Hamacas',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: true,
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
        capacidad_maxima_total: 2,
        acepta_perros: true,
        acepta_gatos: false,
        acepta_cuarentena: false,
        acepta_cachorros: false,
      },
      {
        key: 'hogar5',
        email: 'voluntario5@sgrh-scz.org',
        ci_documento: '9123487-SC',
        telefono_contacto: '+591 75612904',
        zona: 'Sirari',
        tipo_vivienda: TipoVivienda.Departamento,
        tiene_patio_cerrado: false,
        estado_habilitacion: EstadoHabilitacionHogar.Pausado,
        capacidad_maxima_total: 2,
        acepta_perros: false,
        acepta_gatos: true,
        acepta_cuarentena: false,
        acepta_cachorros: true,
      },
      {
        key: 'hogar6',
        email: 'voluntario6@sgrh-scz.org',
        ci_documento: '6789043-SC',
        telefono_contacto: '+591 77031982',
        zona: 'Los Tusequis',
        tipo_vivienda: TipoVivienda.Casa,
        tiene_patio_cerrado: false,
        estado_habilitacion: EstadoHabilitacionHogar.Suspendido,
        capacidad_maxima_total: 1,
        acepta_perros: true,
        acepta_gatos: false,
        acepta_cuarentena: false,
        acepta_cachorros: false,
      },
    ];

    const hogaresMap = new Map<string, string>();
    for (const h of hogaresSeed) {
      const userId = usuariosMap.get(h.email)!.id;
      const [hogarRow] = await db
        .insert(voluntarioHogarPaso)
        .values({
          usuario_id: userId,
          ci_documento: h.ci_documento,
          telefono_contacto: h.telefono_contacto,
          zona_domicilio: obtenerZonaScz(h.zona),
          tipo_vivienda: h.tipo_vivienda,
          tiene_patio_cerrado: h.tiene_patio_cerrado,
          estado_habilitacion: h.estado_habilitacion,
        })
        .onConflictDoUpdate({
          target: voluntarioHogarPaso.usuario_id,
          set: {
            ci_documento: h.ci_documento,
            telefono_contacto: h.telefono_contacto,
            zona_domicilio: obtenerZonaScz(h.zona),
            tipo_vivienda: h.tipo_vivienda,
            tiene_patio_cerrado: h.tiene_patio_cerrado,
            estado_habilitacion: h.estado_habilitacion,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: voluntarioHogarPaso.id });

      await db
        .insert(capacidadHogar)
        .values({
          voluntario_hogar_id: hogarRow.id,
          capacidad_maxima_total: h.capacidad_maxima_total,
          cupos_ocupados_actuales: 0,
          acepta_perros: h.acepta_perros,
          acepta_gatos: h.acepta_gatos,
          acepta_cuarentena: h.acepta_cuarentena,
          acepta_cachorros: h.acepta_cachorros,
        })
        .onConflictDoUpdate({
          target: capacidadHogar.voluntario_hogar_id,
          set: {
            capacidad_maxima_total: h.capacidad_maxima_total,
            acepta_perros: h.acepta_perros,
            acepta_gatos: h.acepta_gatos,
            acepta_cuarentena: h.acepta_cuarentena,
            acepta_cachorros: h.acepta_cachorros,
            actualizado_en: new Date(),
          },
        });

      hogaresMap.set(h.key, hogarRow.id);
    }

    // =========================================================================
    // 5. POSTULANTES ADOPTANTES (6 postulantes >= 21 años)
    // =========================================================================
    const postulantesSeed: ReadonlyArray<{
      key: string;
      email: string;
      ci_documento: string;
      fecha_nacimiento: string;
      ocupacion: string;
      direccion_domicilio: string;
      zona: ZonaSantaCruz;
      telefono_contacto: string;
      estado_postulante: EstadoPostulante;
    }> = [
      {
        key: 'p1',
        email: 'postulante@sgrh-scz.org',
        ci_documento: '7845123-SC',
        fecha_nacimiento: '1996-05-14',
        ocupacion: 'Ingeniera Comercial',
        direccion_domicilio: 'Calle Las Palmeras #128, Barrio Equipetrol',
        zona: 'Equipetrol',
        telefono_contacto: '+591 76045123',
        estado_postulante: EstadoPostulante.Activo,
      },
      {
        key: 'p2',
        email: 'postulante2@sgrh-scz.org',
        ci_documento: '6543219-SC',
        fecha_nacimiento: '1989-11-02',
        ocupacion: 'Arquitecto',
        direccion_domicilio: 'Av. Los Cusis #310, Barrio Las Palmas',
        zona: 'Las Palmas',
        telefono_contacto: '+591 76311209',
        estado_postulante: EstadoPostulante.Activo,
      },
      {
        key: 'p3',
        email: 'postulante3@sgrh-scz.org',
        ci_documento: '8123456-SC',
        fecha_nacimiento: '1993-03-27',
        ocupacion: 'Médica Pediatra',
        direccion_domicilio: 'Calle Tucumán #84, Barrio Urbarí',
        zona: 'Urbarí',
        telefono_contacto: '+591 76890342',
        estado_postulante: EstadoPostulante.Activo,
      },
      {
        key: 'p4',
        email: 'postulante4@sgrh-scz.org',
        ci_documento: '7234598-SC',
        fecha_nacimiento: '1998-08-19',
        ocupacion: 'Diseñador Gráfico',
        direccion_domicilio: 'Av. Mutualista #1540, Los Tusequis',
        zona: 'Los Tusequis',
        telefono_contacto: '+591 77450129',
        estado_postulante: EstadoPostulante.Observado,
      },
      {
        key: 'p5',
        email: 'postulante5@sgrh-scz.org',
        ci_documento: '9045612-SC',
        fecha_nacimiento: '1985-01-30',
        ocupacion: 'Contadora Pública',
        direccion_domicilio: 'Condominio Las Colinas #12, Urubó',
        zona: 'Urubó',
        telefono_contacto: '+591 78023415',
        estado_postulante: EstadoPostulante.Activo,
      },
      {
        key: 'p6',
        email: 'postulante6@sgrh-scz.org',
        ci_documento: '6987432-SC',
        fecha_nacimiento: '1991-09-08',
        ocupacion: 'Abogado',
        direccion_domicilio: 'Calle Córdoba #422, Barrio Sirari',
        zona: 'Sirari',
        telefono_contacto: '+591 75544981',
        estado_postulante: EstadoPostulante.Suspendido,
      },
    ];

    const postulantesMap = new Map<string, string>();
    for (const p of postulantesSeed) {
      const userId = usuariosMap.get(p.email)!.id;
      const [row] = await db
        .insert(postulanteAdoptante)
        .values({
          usuario_id: userId,
          ci_documento: p.ci_documento,
          fecha_nacimiento: p.fecha_nacimiento,
          ocupacion: p.ocupacion,
          direccion_domicilio: p.direccion_domicilio,
          zona_ciudad: obtenerZonaScz(p.zona),
          telefono_contacto: p.telefono_contacto,
          estado_postulante: p.estado_postulante,
        })
        .onConflictDoUpdate({
          target: postulanteAdoptante.usuario_id,
          set: {
            ci_documento: p.ci_documento,
            fecha_nacimiento: p.fecha_nacimiento,
            ocupacion: p.ocupacion,
            direccion_domicilio: p.direccion_domicilio,
            zona_ciudad: obtenerZonaScz(p.zona),
            telefono_contacto: p.telefono_contacto,
            estado_postulante: p.estado_postulante,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: postulanteAdoptante.id });
      postulantesMap.set(p.key, row.id);
    }

    // =========================================================================
    // 6. REPORTES DE RESCATE (20 reportes cubriendo las 19 zonas de SCZ)
    // =========================================================================
    const reportesSeed: ReadonlyArray<{
      codigo: string;
      zona: ZonaSantaCruz;
      latitud: string;
      longitud: string;
      descripcion: string;
      urgencia: UrgenciaRescate;
      estado: EstadoReporteRescate;
      fecha: string;
      registradoPorId: string;
    }> = [
      {
        codigo: 'REP-2026-0001',
        zona: '4to Anillo Norte',
        latitud: '-17.752410',
        longitud: '-63.178320',
        descripcion:
          'Perro mestizo mediano encontrado desorientado con herida superficial en pata delantera cerca del 4to Anillo Norte.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-03-01T09:30:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0002',
        zona: 'Plan 3000',
        latitud: '-17.819540',
        longitud: '-63.136710',
        descripcion:
          'Gata joven rescatada en inmediaciones del Plan 3000 con signos leves de deshidratación, requiere cuarentena preventiva.',
        urgencia: UrgenciaRescate.Alta,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-03-02T08:45:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0003',
        zona: 'Villa 1ro de Mayo',
        latitud: '-17.804210',
        longitud: '-63.128950',
        descripcion:
          'Perra mestiza vista cerca del mercado principal de Villa 1ro de Mayo con cojera leve, pendiente de traslado.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Pendiente,
        fecha: '2026-05-10T14:20:00.000Z',
        registradoPorId: coordinador2.id,
      },
      {
        codigo: 'REP-2026-0004',
        zona: '2do Anillo Sur',
        latitud: '-17.802910',
        longitud: '-63.182340',
        descripcion:
          'Cachorro felino de 3 meses resguardado temporalmente por vecinos en parada del 2do Anillo Sur.',
        urgencia: UrgenciaRescate.Alta,
        estado: EstadoReporteRescate.EnAtencion,
        fecha: '2026-05-11T09:10:00.000Z',
        registradoPorId: coordinador2.id,
      },
      {
        codigo: 'REP-2026-0005',
        zona: 'Pampa de la Isla',
        latitud: '-17.781230',
        longitud: '-63.115420',
        descripcion:
          'Perro grande hallado en terreno baldío de Pampa de la Isla con laceraciones en el lomo, bajo observación.',
        urgencia: UrgenciaRescate.Critica,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-04-20T16:00:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0006',
        zona: '1er Anillo Centro',
        latitud: '-17.783320',
        longitud: '-63.182140',
        descripcion:
          'Gatita de apenas 2 meses encontrada dentro de caja junto a librería en el 1er Anillo Centro.',
        urgencia: UrgenciaRescate.Alta,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-04-12T10:30:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0007',
        zona: '2do Anillo Norte',
        latitud: '-17.767540',
        longitud: '-63.184610',
        descripcion:
          'Perro adulto grande con dermatitis crónica rescatado cerca de la rotonda del 2do Anillo Norte.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-01-25T11:15:00.000Z',
        registradoPorId: coordinador2.id,
      },
      {
        codigo: 'REP-2026-0008',
        zona: '3er Anillo Interno',
        latitud: '-17.761820',
        longitud: '-63.192430',
        descripcion:
          'Perra mestiza sociable encontrada desorientada con collar roto en el 3er Anillo Interno.',
        urgencia: UrgenciaRescate.Baja,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-01-28T13:00:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0009',
        zona: '3er Anillo Externo',
        latitud: '-17.756900',
        longitud: '-63.164200',
        descripcion:
          'Perro macho grande rescatado en inmediaciones de la Feria del 3er Anillo Externo.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-01-30T15:20:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0010',
        zona: '4to Anillo Sur',
        latitud: '-17.812400',
        longitud: '-63.194300',
        descripcion:
          'Gata adulta hallada bajo pasarela peatonal del 4to Anillo Sur con signos de desnutrición.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-02-02T09:00:00.000Z',
        registradoPorId: coordinador2.id,
      },
      {
        codigo: 'REP-2026-0011',
        zona: 'Radial 26',
        latitud: '-17.734110',
        longitud: '-63.175520',
        descripcion:
          'Gato macho adulto abandonado en canasto en la Av. Radial 26, traslado seguro a clínica aliada.',
        urgencia: UrgenciaRescate.Baja,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-02-05T17:10:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0012',
        zona: 'Equipetrol',
        latitud: '-17.768120',
        longitud: '-63.200840',
        descripcion:
          'Perra mediana en celo rescatada en parqueo público de Equipetrol sin identificación.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-02-06T12:40:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0013',
        zona: 'Urbarí',
        latitud: '-17.788540',
        longitud: '-63.198120',
        descripcion:
          'Perro grande rescatado de canal de drenaje en barrio Urbarí tras lluvia intensa.',
        urgencia: UrgenciaRescate.Critica,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-01-12T07:50:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0014',
        zona: 'Las Palmas',
        latitud: '-17.795320',
        longitud: '-63.205410',
        descripcion:
          'Gato joven hallado en área verde de Las Palmas, dócil y con leve conjuntivitis.',
        urgencia: UrgenciaRescate.Baja,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-01-18T16:30:00.000Z',
        registradoPorId: coordinador2.id,
      },
      {
        codigo: 'REP-2026-0015',
        zona: 'Sirari',
        latitud: '-17.760450',
        longitud: '-63.197210',
        descripcion:
          'Perra mestiza mediana abandonada frente a edificio en Sirari, en buen peso corporal.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2025-12-20T10:15:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0016',
        zona: 'Hamacas',
        latitud: '-17.752900',
        longitud: '-63.168400',
        descripcion:
          'Perro macho grande rescatado en esquina de barrio Hamacas con signos de agotamiento.',
        urgencia: UrgenciaRescate.Alta,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2025-12-10T11:20:00.000Z',
        registradoPorId: coordinador2.id,
      },
      {
        codigo: 'REP-2026-0017',
        zona: 'Los Tusequis',
        latitud: '-17.742310',
        longitud: '-63.149820',
        descripcion:
          'Cachorra felina de 3 meses hallada sola en plaza de Los Tusequis, resguardada por voluntaria.',
        urgencia: UrgenciaRescate.Alta,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2026-03-22T15:00:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0018',
        zona: 'Urubó',
        latitud: '-17.758120',
        longitud: '-63.241930',
        descripcion:
          'Perro adulto grande encontrado cerca de camino vecinal en el Urubó con collar sin placa.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Rescatado,
        fecha: '2025-09-02T09:40:00.000Z',
        registradoPorId: coordinador.id,
      },
      {
        codigo: 'REP-2026-0019',
        zona: 'Los Lotes',
        latitud: '-17.854320',
        longitud: '-63.169540',
        descripcion:
          'Aviso vecinal de camada en galería comercial de Los Lotes, pendiente de verificación en campo.',
        urgencia: UrgenciaRescate.Media,
        estado: EstadoReporteRescate.Pendiente,
        fecha: '2026-05-12T18:00:00.000Z',
        registradoPorId: coordinador2.id,
      },
      {
        codigo: 'REP-2026-0020',
        zona: 'Los Lotes',
        latitud: '-17.859100',
        longitud: '-63.173200',
        descripcion:
          'Reporte de canino herido en avenida principal de Los Lotes; patrulla recorrió la zona sin hallazgo.',
        urgencia: UrgenciaRescate.Baja,
        estado: EstadoReporteRescate.CerradoSinHallazgo,
        fecha: '2026-04-28T20:15:00.000Z',
        registradoPorId: coordinador2.id,
      },
    ];

    const reportesMap = new Map<string, string>();
    for (const r of reportesSeed) {
      const [row] = await db
        .insert(reporteRescate)
        .values({
          codigo_reporte: r.codigo,
          fecha_hora_reporte: isoDate(r.fecha),
          zona_ubicacion: obtenerZonaScz(r.zona),
          latitud: r.latitud,
          longitud: r.longitud,
          descripcion_situacion: r.descripcion,
          urgencia: r.urgencia,
          estado_reporte: r.estado,
          foto_inicial_url: `https://cdn.sgrh-scz.local/rescates/${r.codigo.toLowerCase()}.jpg`,
          registrado_por_id: r.registradoPorId,
        })
        .onConflictDoUpdate({
          target: reporteRescate.codigo_reporte,
          set: {
            zona_ubicacion: obtenerZonaScz(r.zona),
            latitud: r.latitud,
            longitud: r.longitud,
            descripcion_situacion: r.descripcion,
            urgencia: r.urgencia,
            estado_reporte: r.estado,
            foto_inicial_url: `https://cdn.sgrh-scz.local/rescates/${r.codigo.toLowerCase()}.jpg`,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: reporteRescate.id });
      reportesMap.set(r.codigo, row.id);
    }

    // =========================================================================
    // 7. ANIMALES RESCATADOS (18: SCZ-2026-0001..0018), FICHA, CONDUCTA, HISTORIAL
    // =========================================================================
    interface AnimalSeed {
      codigo: string;
      reporteCodigo: string;
      nombre: string;
      especie: EspecieAnimal;
      raza: string;
      sexo: SexoAnimal;
      edadMeses: number;
      tamano: TamanoAnimal;
      estado: EstadoAnimal;
      fechaIngreso: string;
      color: string;
      senas: string;
      pesoKg: string;
      microchip: string | null;
      obsFisicas: string;
      conducta: {
        nivel_energia: number;
        apto_con_perros: boolean;
        apto_con_gatos: boolean;
        apto_con_ninos: boolean;
        requiere_patio_cerrado: boolean;
        observaciones: string;
      };
    }

    const animalesSeed: ReadonlyArray<AnimalSeed> = [
      {
        codigo: 'SCZ-2026-0001',
        reporteCodigo: 'REP-2026-0001',
        nombre: 'Toby',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo',
        sexo: SexoAnimal.Macho,
        edadMeses: 18,
        tamano: TamanoAnimal.Mediano,
        estado: EstadoAnimal.EnTratamiento,
        fechaIngreso: '2026-03-01T10:00:00.000Z',
        color: 'Canela con pecho blanco',
        senas: 'Cicatriz leve en oreja izquierda',
        pesoKg: '14.50',
        microchip: null,
        obsFisicas:
          'Buen estado general salvo raspón superficial tratado. Vacunas completas, pendiente de esterilización (RN-01).',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: false,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Sociable con personas y perros, activo durante paseos.',
        },
      },
      {
        codigo: 'SCZ-2026-0002',
        reporteCodigo: 'REP-2026-0002',
        nombre: 'Misha',
        especie: EspecieAnimal.Gato,
        raza: 'Doméstico de pelo corto',
        sexo: SexoAnimal.Hembra,
        edadMeses: 8,
        tamano: TamanoAnimal.Pequeno,
        estado: EstadoAnimal.EnCuarentena,
        fechaIngreso: '2026-03-02T09:15:00.000Z',
        color: 'Atigrado gris',
        senas: 'Ojos verdes y mancha blanca en el mentón',
        pesoKg: '2.80',
        microchip: null,
        obsFisicas: 'En observación sanitaria preventiva durante 14 días.',
        conducta: {
          nivel_energia: 2,
          apto_con_perros: false,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: false,
          observaciones: 'Tranquila, algo tímida al inicio pero dócil.',
        },
      },
      {
        codigo: 'SCZ-2026-0003',
        reporteCodigo: 'REP-2026-0003',
        nombre: 'Canela',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo camba',
        sexo: SexoAnimal.Hembra,
        edadMeses: 10,
        tamano: TamanoAnimal.Mediano,
        estado: EstadoAnimal.Reportado,
        fechaIngreso: '2026-05-10T15:00:00.000Z',
        color: 'Dorado claro',
        senas: 'Cola ligeramente enroscada y hocico oscuro',
        pesoKg: '11.20',
        microchip: null,
        obsFisicas: 'Pendiente de evaluación veterinaria inicial.',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: false,
          observaciones: 'Dócil según vecinos que reportaron el caso.',
        },
      },
      {
        codigo: 'SCZ-2026-0004',
        reporteCodigo: 'REP-2026-0004',
        nombre: 'Copito',
        especie: EspecieAnimal.Gato,
        raza: 'Doméstico de pelo largo',
        sexo: SexoAnimal.Macho,
        edadMeses: 3,
        tamano: TamanoAnimal.Pequeno,
        estado: EstadoAnimal.Reportado,
        fechaIngreso: '2026-05-11T10:00:00.000Z',
        color: 'Blanco con orejas crema',
        senas: 'Ojos celestes y punta de cola gris',
        pesoKg: '1.15',
        microchip: null,
        obsFisicas: 'Cachorro lactante destetado recientemente.',
        conducta: {
          nivel_energia: 4,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: false,
          observaciones: 'Juguetón y curioso.',
        },
      },
      {
        codigo: 'SCZ-2026-0005',
        reporteCodigo: 'REP-2026-0005',
        nombre: 'Rocky',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo pastor',
        sexo: SexoAnimal.Macho,
        edadMeses: 24,
        tamano: TamanoAnimal.Grande,
        estado: EstadoAnimal.EnCuarentena,
        fechaIngreso: '2026-04-20T17:30:00.000Z',
        color: 'Negro con fuego',
        senas: 'Marca blanca pequeña en el tórax',
        pesoKg: '24.60',
        microchip: null,
        obsFisicas: 'Laceraciones tratadas en lomo, en cuarentena de 14 días.',
        conducta: {
          nivel_energia: 4,
          apto_con_perros: false,
          apto_con_gatos: false,
          apto_con_ninos: false,
          requiere_patio_cerrado: true,
          observaciones: 'Protector y desconfiado hasta ganar confianza.',
        },
      },
      {
        codigo: 'SCZ-2026-0006',
        reporteCodigo: 'REP-2026-0006',
        nombre: 'Pelusa',
        especie: EspecieAnimal.Gato,
        raza: 'Mestizo siamés',
        sexo: SexoAnimal.Hembra,
        edadMeses: 2,
        tamano: TamanoAnimal.Pequeno,
        estado: EstadoAnimal.EnTratamiento,
        fechaIngreso: '2026-04-12T12:00:00.000Z',
        color: 'Crema con puntos chocolate',
        senas: 'Mancha oscura triangular en la nariz',
        pesoKg: '0.95',
        microchip: null,
        obsFisicas:
          'Cachorra < 4 meses con exención etaria temporal de esterilización.',
        conducta: {
          nivel_energia: 4,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: false,
          observaciones: 'Muy cariñosa, ronronea al contacto.',
        },
      },
      {
        codigo: 'SCZ-2026-0007',
        reporteCodigo: 'REP-2026-0007',
        nombre: 'Max',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo labrador',
        sexo: SexoAnimal.Macho,
        edadMeses: 36,
        tamano: TamanoAnimal.Grande,
        estado: EstadoAnimal.EnTratamiento,
        fechaIngreso: '2026-01-25T13:00:00.000Z',
        color: 'Negro brillante',
        senas: 'Canas leves en el mentón y callos en codos',
        pesoKg: '27.40',
        microchip: '982000412340007',
        obsFisicas:
          'Alta médica revocada temporalmente por rebrote dermatológico alérgico.',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Obediente, responde a órdenes básicas.',
        },
      },
      {
        codigo: 'SCZ-2026-0008',
        reporteCodigo: 'REP-2026-0008',
        nombre: 'Luna',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo beagle',
        sexo: SexoAnimal.Hembra,
        edadMeses: 14,
        tamano: TamanoAnimal.Mediano,
        estado: EstadoAnimal.ListoParaAdopcion,
        fechaIngreso: '2026-01-28T14:30:00.000Z',
        color: 'Tricolor café, blanco y negro',
        senas: 'Orejas largas caídas y pecas en las patas',
        pesoKg: '12.10',
        microchip: '982000412340008',
        obsFisicas: 'Protocolo sanitario completo y esterilizada.',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Excelente con familias y niños mayores de 5 años.',
        },
      },
      {
        codigo: 'SCZ-2026-0009',
        reporteCodigo: 'REP-2026-0009',
        nombre: 'Bruno',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo boxer',
        sexo: SexoAnimal.Macho,
        edadMeses: 20,
        tamano: TamanoAnimal.Grande,
        estado: EstadoAnimal.ListoParaAdopcion,
        fechaIngreso: '2026-01-30T16:40:00.000Z',
        color: 'Atigrado café oscuro',
        senas: 'Pecho blanco amplio y hocico chato',
        pesoKg: '23.80',
        microchip: '982000412340009',
        obsFisicas: 'Sano, vacunado y esterilizado.',
        conducta: {
          nivel_energia: 5,
          apto_con_perros: true,
          apto_con_gatos: false,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Alta energía; disfruta caminatas diarias largas.',
        },
      },
      {
        codigo: 'SCZ-2026-0010',
        reporteCodigo: 'REP-2026-0010',
        nombre: 'Nina',
        especie: EspecieAnimal.Gato,
        raza: 'Calicó doméstico',
        sexo: SexoAnimal.Hembra,
        edadMeses: 11,
        tamano: TamanoAnimal.Pequeno,
        estado: EstadoAnimal.ListoParaAdopcion,
        fechaIngreso: '2026-02-02T11:00:00.000Z',
        color: 'Blanco, naranja y negro',
        senas: 'Parche naranja sobre ojo derecho',
        pesoKg: '3.40',
        microchip: '982000412340010',
        obsFisicas: 'Recuperada totalmente, esterilizada.',
        conducta: {
          nivel_energia: 2,
          apto_con_perros: false,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Requiere malla o cerramiento seguro para evitar fugas.',
        },
      },
      {
        codigo: 'SCZ-2026-0011',
        reporteCodigo: 'REP-2026-0011',
        nombre: 'Simón',
        especie: EspecieAnimal.Gato,
        raza: 'Doméstico de pelo corto',
        sexo: SexoAnimal.Macho,
        edadMeses: 16,
        tamano: TamanoAnimal.Pequeno,
        estado: EstadoAnimal.ListoParaAdopcion,
        fechaIngreso: '2026-02-05T18:30:00.000Z',
        color: 'Negro sólido',
        senas: 'Ojos ámbar y pequeño corte en oreja derecha',
        pesoKg: '4.10',
        microchip: '982000412340011',
        obsFisicas: 'Exento temporal por salud (soplo cardíaco leve en control).',
        conducta: {
          nivel_energia: 1,
          apto_con_perros: false,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: false,
          observaciones: 'Ideal para departamento tranquilo.',
        },
      },
      {
        codigo: 'SCZ-2026-0012',
        reporteCodigo: 'REP-2026-0012',
        nombre: 'Kiara',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo criollo',
        sexo: SexoAnimal.Hembra,
        edadMeses: 22,
        tamano: TamanoAnimal.Mediano,
        estado: EstadoAnimal.ListoParaAdopcion,
        fechaIngreso: '2026-02-06T14:00:00.000Z',
        color: 'Miel con máscara negra',
        senas: 'Orejas semierguidas',
        pesoKg: '15.30',
        microchip: '982000412340012',
        obsFisicas: 'Esterilizada y con esquema completo al día.',
        conducta: {
          nivel_energia: 4,
          apto_con_perros: true,
          apto_con_gatos: false,
          apto_con_ninos: false,
          requiere_patio_cerrado: true,
          observaciones: 'Requiere hogar adulto sin niños pequeños y patio cerrado.',
        },
      },
      {
        codigo: 'SCZ-2026-0013',
        reporteCodigo: 'REP-2026-0013',
        nombre: 'Thor',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo rottweiler',
        sexo: SexoAnimal.Macho,
        edadMeses: 30,
        tamano: TamanoAnimal.Grande,
        estado: EstadoAnimal.EnProcesoAdopcion,
        fechaIngreso: '2026-01-12T09:00:00.000Z',
        color: 'Negro con marcas café',
        senas: 'Complexión robusta y cola entera',
        pesoKg: '29.50',
        microchip: '982000412340013',
        obsFisicas: 'Protocolo sanitario completo y esterilizado.',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: false,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Noble y calmado dentro del domicilio.',
        },
      },
      {
        codigo: 'SCZ-2026-0014',
        reporteCodigo: 'REP-2026-0014',
        nombre: 'Coco',
        especie: EspecieAnimal.Gato,
        raza: 'Doméstico de pelo corto',
        sexo: SexoAnimal.Macho,
        edadMeses: 9,
        tamano: TamanoAnimal.Pequeno,
        estado: EstadoAnimal.EnProcesoAdopcion,
        fechaIngreso: '2026-01-18T18:00:00.000Z',
        color: 'Naranja atigrado',
        senas: 'Guantes blancos en las patas delanteras',
        pesoKg: '3.60',
        microchip: '982000412340014',
        obsFisicas: 'Alta médica vigente y esterilización completada.',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: false,
          observaciones: 'Muy sociable y curioso con visitas.',
        },
      },
      {
        codigo: 'SCZ-2026-0015',
        reporteCodigo: 'REP-2026-0015',
        nombre: 'Bella',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo golden',
        sexo: SexoAnimal.Hembra,
        edadMeses: 15,
        tamano: TamanoAnimal.Mediano,
        estado: EstadoAnimal.Adoptado,
        fechaIngreso: '2025-12-20T12:00:00.000Z',
        color: 'Dorado suave',
        senas: 'Pelaje ondulado y nariz rosada',
        pesoKg: '16.40',
        microchip: '982000412340015',
        obsFisicas: 'Entregada en adopción bajo contrato vigente CTR-2026-0001.',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Muy apegada a la familia y fácil de entrenar.',
        },
      },
      {
        codigo: 'SCZ-2026-0016',
        reporteCodigo: 'REP-2026-0016',
        nombre: 'Duque',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo dálmata',
        sexo: SexoAnimal.Macho,
        edadMeses: 26,
        tamano: TamanoAnimal.Grande,
        estado: EstadoAnimal.Adoptado,
        fechaIngreso: '2025-12-10T13:00:00.000Z',
        color: 'Blanco con manchas negras',
        senas: 'Mancha negra en forma de corazón en el costado',
        pesoKg: '22.90',
        microchip: '982000412340016',
        obsFisicas: 'Contrato vigente CTR-2026-0002 bajo seguimiento reforzado.',
        conducta: {
          nivel_energia: 4,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Necesita espacio amplio y paseos constantes.',
        },
      },
      {
        codigo: 'SCZ-2026-0017',
        reporteCodigo: 'REP-2026-0017',
        nombre: 'Mia',
        especie: EspecieAnimal.Gato,
        raza: 'Carey doméstico',
        sexo: SexoAnimal.Hembra,
        edadMeses: 3,
        tamano: TamanoAnimal.Pequeno,
        estado: EstadoAnimal.Adoptado,
        fechaIngreso: '2026-03-22T16:30:00.000Z',
        color: 'Carey negro y miel',
        senas: 'Pata trasera izquierda color miel',
        pesoKg: '1.40',
        microchip: '982000412340017',
        obsFisicas:
          'Adoptada con exención etaria (< 4 meses) y compromiso diferido vencido.',
        conducta: {
          nivel_energia: 4,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: false,
          observaciones: 'Afectuosa y activa.',
        },
      },
      {
        codigo: 'SCZ-2026-0018',
        reporteCodigo: 'REP-2026-0018',
        nombre: 'Zeus',
        especie: EspecieAnimal.Perro,
        raza: 'Mestizo siberiano',
        sexo: SexoAnimal.Macho,
        edadMeses: 40,
        tamano: TamanoAnimal.Grande,
        estado: EstadoAnimal.CerradoExitoso,
        fechaIngreso: '2025-09-02T11:30:00.000Z',
        color: 'Gris lobo y blanco',
        senas: 'Heterocromía (un ojo azul y uno café)',
        pesoKg: '26.20',
        microchip: '982000412340018',
        obsFisicas:
          'Adopción cerrada exitosamente tras completar los 3 hitos de seguimiento.',
        conducta: {
          nivel_energia: 3,
          apto_con_perros: true,
          apto_con_gatos: true,
          apto_con_ninos: true,
          requiere_patio_cerrado: true,
          observaciones: 'Tranquilo, sociable y adaptado a vida familiar.',
        },
      },
    ];

    const animalesMap = new Map<
      string,
      { id: string; seed: AnimalSeed }
    >();

    for (const a of animalesSeed) {
      const reporteId = reportesMap.get(a.reporteCodigo)!;
      const [animalRow] = await db
        .insert(animalRescatado)
        .values({
          codigo_unico_animal: a.codigo,
          nombre_temporal: a.nombre,
          especie: a.especie,
          raza_mestizaje: a.raza,
          sexo: a.sexo,
          edad_estimada_meses: a.edadMeses,
          tamano: a.tamano,
          estado_actual: a.estado,
          fecha_ingreso: isoDate(a.fechaIngreso),
          reporte_rescate_id: reporteId,
        })
        .onConflictDoUpdate({
          target: animalRescatado.codigo_unico_animal,
          set: {
            nombre_temporal: a.nombre,
            especie: a.especie,
            raza_mestizaje: a.raza,
            sexo: a.sexo,
            edad_estimada_meses: a.edadMeses,
            tamano: a.tamano,
            estado_actual: a.estado,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: animalRescatado.id });

      await db
        .insert(fichaIdentificacion)
        .values({
          animal_id: animalRow.id,
          color_pelaje: a.color,
          senas_particulares: a.senas,
          peso_ingreso_kg: a.pesoKg,
          numero_microchip: a.microchip,
          foto_principal_url: `https://cdn.sgrh-scz.local/animales/${a.codigo.toLowerCase()}.jpg`,
          observaciones_fisicas: a.obsFisicas,
        })
        .onConflictDoUpdate({
          target: fichaIdentificacion.animal_id,
          set: {
            color_pelaje: a.color,
            senas_particulares: a.senas,
            peso_ingreso_kg: a.pesoKg,
            numero_microchip: a.microchip,
            foto_principal_url: `https://cdn.sgrh-scz.local/animales/${a.codigo.toLowerCase()}.jpg`,
            observaciones_fisicas: a.obsFisicas,
            actualizado_en: new Date(),
          },
        });

      const evalExistente = await db
        .select({ id: evaluacionConductual.id })
        .from(evaluacionConductual)
        .where(eq(evaluacionConductual.animal_id, animalRow.id))
        .limit(1);

      if (evalExistente.length === 0) {
        await db.insert(evaluacionConductual).values({
          animal_id: animalRow.id,
          fecha_evaluacion: new Date(isoDate(a.fechaIngreso).getTime() + 3_600_000),
          nivel_energia: a.conducta.nivel_energia,
          apto_con_perros: a.conducta.apto_con_perros,
          apto_con_gatos: a.conducta.apto_con_gatos,
          apto_con_ninos: a.conducta.apto_con_ninos,
          requiere_patio_cerrado: a.conducta.requiere_patio_cerrado,
          observaciones_conducta: a.conducta.observaciones,
          evaluador_id: evaluador.id,
        });
      }

      // Historial estrictamente validado contra TRANSICIONES_ANIMAL (append-only)
      const ruta = RUTA_ESTADOS_ANIMAL[a.estado];
      const baseMs = isoDate(a.fechaIngreso).getTime();
      for (let i = 0; i < ruta.length; i++) {
        const estadoAnterior = i === 0 ? null : ruta[i - 1];
        const estadoNuevo = ruta[i];
        await registrarHistorialSiNoExiste(db, {
          animalId: animalRow.id,
          estadoAnterior,
          estadoNuevo,
          motivoCambio:
            i === 0
              ? `Ingreso inicial desde reporte de rescate ${a.reporteCodigo}`
              : `Transición operativa validada: ${estadoAnterior} -> ${estadoNuevo} (${a.codigo})`,
          usuarioResponsableId:
            estadoNuevo === EstadoAnimal.ListoParaAdopcion
              ? veterinario1.id
              : estadoNuevo === EstadoAnimal.EnProcesoAdopcion ||
                  estadoNuevo === EstadoAnimal.Adoptado ||
                  estadoNuevo === EstadoAnimal.CerradoExitoso
                ? evaluador.id
                : coordinador.id,
          fechaCambio: new Date(baseMs + i * 86_400_000),
        });
      }

      animalesMap.set(a.codigo, { id: animalRow.id, seed: a });
    }

    // =========================================================================
    // 8. ASIGNACIONES HOGAR TEMPORAL (16), BITÁCORA (16) Y RELEVOS (3)
    // =========================================================================
    const asignacionesSeed: ReadonlyArray<{
      key: string;
      animalCodigo: string;
      hogarKey: string;
      fechaInicio: string;
      fechaFinEstimada: string | null;
      fechaFinReal: string | null;
      estado: EstadoAsignacionHogar;
      notas: string;
    }> = [
      // hogar1 (max 3, perros, cuarentena, cachorros) -> 2 Activas
      {
        key: 'asig-toby-h1',
        animalCodigo: 'SCZ-2026-0001',
        hogarKey: 'hogar1',
        fechaInicio: '2026-03-02T14:00:00.000Z',
        fechaFinEstimada: '2026-06-02T14:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Seguimiento de curación de pata delantera y paseos cortos.',
      },
      {
        key: 'asig-rocky-h1',
        animalCodigo: 'SCZ-2026-0005',
        hogarKey: 'hogar1',
        fechaInicio: '2026-04-21T10:00:00.000Z',
        fechaFinEstimada: '2026-05-21T10:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Área aislada para cuarentena y curaciones tópicas diarias.',
      },
      {
        key: 'asig-bella-h1',
        animalCodigo: 'SCZ-2026-0015',
        hogarKey: 'hogar1',
        fechaInicio: '2025-12-22T11:00:00.000Z',
        fechaFinEstimada: '2026-04-05T11:00:00.000Z',
        fechaFinReal: '2026-04-03T16:00:00.000Z',
        estado: EstadoAsignacionHogar.Finalizada,
        notas: 'Finalizada por entrega en adopción contrato CTR-2026-0001.',
      },
      {
        key: 'asig-luna-h1-rel',
        animalCodigo: 'SCZ-2026-0008',
        hogarKey: 'hogar1',
        fechaInicio: '2026-01-30T10:00:00.000Z',
        fechaFinEstimada: '2026-03-30T10:00:00.000Z',
        fechaFinReal: '2026-02-25T15:00:00.000Z',
        estado: EstadoAsignacionHogar.Relevada,
        notas: 'Relevada a hogar3 por viaje laboral programado de la voluntaria.',
      },
      // hogar2 (max 2, perros, gatos, cachorros) -> 2 Activas (capacidad llena)
      {
        key: 'asig-pelusa-h2',
        animalCodigo: 'SCZ-2026-0006',
        hogarKey: 'hogar2',
        fechaInicio: '2026-04-13T10:00:00.000Z',
        fechaFinEstimada: '2026-06-13T10:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Cachorra en recuperación nutricional con ración húmeda 4 veces al día.',
      },
      {
        key: 'asig-bruno-h2',
        animalCodigo: 'SCZ-2026-0009',
        hogarKey: 'hogar2',
        fechaInicio: '2026-02-01T15:00:00.000Z',
        fechaFinEstimada: '2026-05-30T15:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Listo para adopción; requiere paseos matutino y vespertino.',
      },
      {
        key: 'asig-duque-h2',
        animalCodigo: 'SCZ-2026-0016',
        hogarKey: 'hogar2',
        fechaInicio: '2025-12-12T10:00:00.000Z',
        fechaFinEstimada: '2026-03-15T10:00:00.000Z',
        fechaFinReal: '2026-03-12T14:00:00.000Z',
        estado: EstadoAsignacionHogar.Finalizada,
        notas: 'Finalizada por entrega en adopción contrato CTR-2026-0002.',
      },
      {
        key: 'asig-nina-h2-rel',
        animalCodigo: 'SCZ-2026-0010',
        hogarKey: 'hogar2',
        fechaInicio: '2026-02-04T11:00:00.000Z',
        fechaFinEstimada: '2026-04-04T11:00:00.000Z',
        fechaFinReal: '2026-03-05T16:00:00.000Z',
        estado: EstadoAsignacionHogar.Relevada,
        notas: 'Relevada a hogar3 por fin de plazo acordado.',
      },
      // hogar3 (max 4, todos) -> 3 Activas
      {
        key: 'asig-misha-h3',
        animalCodigo: 'SCZ-2026-0002',
        hogarKey: 'hogar3',
        fechaInicio: '2026-03-03T10:00:00.000Z',
        fechaFinEstimada: '2026-05-30T10:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Ambiente aislado ventilado para cuarentena felina.',
      },
      {
        key: 'asig-luna-h3',
        animalCodigo: 'SCZ-2026-0008',
        hogarKey: 'hogar3',
        fechaInicio: '2026-02-25T16:00:00.000Z',
        fechaFinEstimada: '2026-06-25T16:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Recepción por relevo desde hogar1; excelente adaptación al patio.',
      },
      {
        key: 'asig-nina-h3',
        animalCodigo: 'SCZ-2026-0010',
        hogarKey: 'hogar3',
        fechaInicio: '2026-03-05T17:00:00.000Z',
        fechaFinEstimada: '2026-06-05T17:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Recepción por relevo desde hogar2; zona felina con mallas.',
      },
      {
        key: 'asig-zeus-h3',
        animalCodigo: 'SCZ-2026-0018',
        hogarKey: 'hogar3',
        fechaInicio: '2025-09-05T09:00:00.000Z',
        fechaFinEstimada: '2025-10-20T09:00:00.000Z',
        fechaFinReal: '2025-10-18T12:00:00.000Z',
        estado: EstadoAsignacionHogar.Finalizada,
        notas: 'Finalizada por adopción exitosa contrato CTR-2026-0004.',
      },
      // hogar4 (max 2, perros adultos) -> 2 Activas (capacidad llena)
      {
        key: 'asig-max-h4',
        animalCodigo: 'SCZ-2026-0007',
        hogarKey: 'hogar4',
        fechaInicio: '2026-01-27T11:00:00.000Z',
        fechaFinEstimada: '2026-06-30T11:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Baños medicados semanales para control dermatológico.',
      },
      {
        key: 'asig-kiara-h4',
        animalCodigo: 'SCZ-2026-0012',
        hogarKey: 'hogar4',
        fechaInicio: '2026-02-08T10:00:00.000Z',
        fechaFinEstimada: '2026-06-15T10:00:00.000Z',
        fechaFinReal: null,
        estado: EstadoAsignacionHogar.Activa,
        notas: 'Patio cerrado de 2m ideal para Kiara mientras espera familia.',
      },
      // hogar5 (Pausado, max 2, gatos) -> 0 Activas
      {
        key: 'asig-simon-h5',
        animalCodigo: 'SCZ-2026-0011',
        hogarKey: 'hogar5',
        fechaInicio: '2026-02-07T14:00:00.000Z',
        fechaFinEstimada: '2026-04-07T14:00:00.000Z',
        fechaFinReal: '2026-04-01T10:00:00.000Z',
        estado: EstadoAsignacionHogar.Finalizada,
        notas: 'Hogar pausado temporalmente tras cierre de acogida.',
      },
      // hogar6 (Suspendido, max 1, perros) -> 0 Activas
      {
        key: 'asig-thor-h6-can',
        animalCodigo: 'SCZ-2026-0013',
        hogarKey: 'hogar6',
        fechaInicio: '2026-01-14T09:00:00.000Z',
        fechaFinEstimada: '2026-02-14T09:00:00.000Z',
        fechaFinReal: '2026-01-16T11:00:00.000Z',
        estado: EstadoAsignacionHogar.Cancelada,
        notas: 'Cancelada administrativamente al suspenderse habilitación del hogar.',
      },
    ];

    const asignacionesMap = new Map<string, string>();
    for (const asig of asignacionesSeed) {
      const animalId = animalesMap.get(asig.animalCodigo)!.id;
      const hogarId = hogaresMap.get(asig.hogarKey)!;
      const fechaInicioDate = isoDate(asig.fechaInicio);

      const existente = await db
        .select({ id: asignacionHogarTemporal.id })
        .from(asignacionHogarTemporal)
        .where(
          and(
            eq(asignacionHogarTemporal.animal_id, animalId),
            eq(asignacionHogarTemporal.voluntario_hogar_id, hogarId),
            eq(asignacionHogarTemporal.fecha_inicio, fechaInicioDate),
          ),
        )
        .limit(1);

      if (existente.length > 0) {
        asignacionesMap.set(asig.key, existente[0].id);
      } else {
        const [creada] = await db
          .insert(asignacionHogarTemporal)
          .values({
            animal_id: animalId,
            voluntario_hogar_id: hogarId,
            fecha_inicio: fechaInicioDate,
            fecha_fin_estimada: asig.fechaFinEstimada
              ? isoDate(asig.fechaFinEstimada)
              : null,
            fecha_fin_real: asig.fechaFinReal ? isoDate(asig.fechaFinReal) : null,
            estado_asignacion: asig.estado,
            notas_entrega: asig.notas,
          })
          .returning({ id: asignacionHogarTemporal.id });
        asignacionesMap.set(asig.key, creada.id);
      }
    }

    // Sincronizar capacidad_hogar.cupos_ocupados_actuales al conteo REAL de 'Activa'
    for (const h of hogaresSeed) {
      const hogarId = hogaresMap.get(h.key)!;
      const [{ total }] = await db
        .select({ total: count() })
        .from(asignacionHogarTemporal)
        .where(
          and(
            eq(asignacionHogarTemporal.voluntario_hogar_id, hogarId),
            eq(asignacionHogarTemporal.estado_asignacion, EstadoAsignacionHogar.Activa),
          ),
        );

      const ocupados = Number(total);
      if (ocupados > h.capacidad_maxima_total) {
        throw new Error(
          `Inconsistencia de capacidad en ${h.key}: ${ocupados} ocupados > ${h.capacidad_maxima_total}`,
        );
      }

      await db
        .update(capacidadHogar)
        .set({ cupos_ocupados_actuales: ocupados, actualizado_en: new Date() })
        .where(eq(capacidadHogar.voluntario_hogar_id, hogarId));
    }

    // 16 entradas de bitácora diaria de cuidado
    const bitacorasSeed: ReadonlyArray<{
      asigKey: string;
      fecha: string;
      animo: EstadoAnimoAnimal;
      apetito: NivelApetito;
      observacion: string;
    }> = [
      {
        asigKey: 'asig-toby-h1',
        fecha: '2026-03-04T19:00:00.000Z',
        animo: EstadoAnimoAnimal.Tranquilo,
        apetito: NivelApetito.Normal,
        observacion: 'Descansó bien, curación de pata sin sangrado.',
      },
      {
        asigKey: 'asig-toby-h1',
        fecha: '2026-03-10T19:00:00.000Z',
        animo: EstadoAnimoAnimal.Optimo,
        apetito: NivelApetito.Normal,
        observacion: 'Camina con normalidad y muestra gran sociabilidad.',
      },
      {
        asigKey: 'asig-rocky-h1',
        fecha: '2026-04-22T18:30:00.000Z',
        animo: EstadoAnimoAnimal.Ansioso,
        apetito: NivelApetito.Disminuido,
        observacion: 'Aún alerta ante ruidos externos, comió la mitad de la porción.',
      },
      {
        asigKey: 'asig-rocky-h1',
        fecha: '2026-04-28T18:30:00.000Z',
        animo: EstadoAnimoAnimal.Tranquilo,
        apetito: NivelApetito.Normal,
        observacion: 'Mejora notable en heridas del lomo; acepta caricias breves.',
      },
      {
        asigKey: 'asig-pelusa-h2',
        fecha: '2026-04-15T12:00:00.000Z',
        animo: EstadoAnimoAnimal.Optimo,
        apetito: NivelApetito.Aumentado,
        observacion: 'Subió 120g esta semana, juega con cascabel.',
      },
      {
        asigKey: 'asig-pelusa-h2',
        fecha: '2026-04-22T12:00:00.000Z',
        animo: EstadoAnimoAnimal.Optimo,
        apetito: NivelApetito.Normal,
        observacion: 'Usa el arenero sin inconvenientes y duerme tranquila.',
      },
      {
        asigKey: 'asig-bruno-h2',
        fecha: '2026-02-05T20:00:00.000Z',
        animo: EstadoAnimoAnimal.Optimo,
        apetito: NivelApetito.Aumentado,
        observacion: 'Excelente respuesta al paseo con pechera.',
      },
      {
        asigKey: 'asig-bruno-h2',
        fecha: '2026-03-01T20:00:00.000Z',
        animo: EstadoAnimoAnimal.Ansioso,
        apetito: NivelApetito.Normal,
        observacion: 'Demanda mayor actividad física durante la tarde.',
      },
      {
        asigKey: 'asig-misha-h3',
        fecha: '2026-03-05T17:00:00.000Z',
        animo: EstadoAnimoAnimal.Decaido,
        apetito: NivelApetito.Disminuido,
        observacion: 'Aún tímida durante cuarentena; se mantiene hidratación.',
      },
      {
        asigKey: 'asig-misha-h3',
        fecha: '2026-03-12T17:00:00.000Z',
        animo: EstadoAnimoAnimal.Tranquilo,
        apetito: NivelApetito.Normal,
        observacion: 'Ya se acerca a comer en presencia de la voluntaria.',
      },
      {
        asigKey: 'asig-luna-h3',
        fecha: '2026-02-27T18:00:00.000Z',
        animo: EstadoAnimoAnimal.Optimo,
        apetito: NivelApetito.Normal,
        observacion: 'Se adaptó rápidamente al relevo y juega en el patio.',
      },
      {
        asigKey: 'asig-nina-h3',
        fecha: '2026-03-07T18:00:00.000Z',
        animo: EstadoAnimoAnimal.Tranquilo,
        apetito: NivelApetito.Normal,
        observacion: 'Usa rascador y descansa junto a ventana con malla.',
      },
      {
        asigKey: 'asig-max-h4',
        fecha: '2026-02-15T19:30:00.000Z',
        animo: EstadoAnimoAnimal.Decaido,
        apetito: NivelApetito.Normal,
        observacion: 'Presentó picazón leve; se agenda control dermatológico.',
      },
      {
        asigKey: 'asig-max-h4',
        fecha: '2026-03-02T19:30:00.000Z',
        animo: EstadoAnimoAnimal.Tranquilo,
        apetito: NivelApetito.Normal,
        observacion: 'Respuesta positiva al primer baño medicado.',
      },
      {
        asigKey: 'asig-kiara-h4',
        fecha: '2026-02-12T18:15:00.000Z',
        animo: EstadoAnimoAnimal.Optimo,
        apetito: NivelApetito.Normal,
        observacion: 'Muy obediente con los adultos de la casa.',
      },
      {
        asigKey: 'asig-bella-h1',
        fecha: '2026-01-15T19:00:00.000Z',
        animo: EstadoAnimoAnimal.Optimo,
        apetito: NivelApetito.Normal,
        observacion: 'Excelente estado previo al proceso de adopción.',
      },
    ];

    for (const b of bitacorasSeed) {
      const asigId = asignacionesMap.get(b.asigKey)!;
      const fechaDate = isoDate(b.fecha);
      const existe = await db
        .select({ id: bitacoraCuidadoHogar.id })
        .from(bitacoraCuidadoHogar)
        .where(
          and(
            eq(bitacoraCuidadoHogar.asignacion_id, asigId),
            eq(bitacoraCuidadoHogar.fecha_registro, fechaDate),
          ),
        )
        .limit(1);

      if (existe.length === 0) {
        await db.insert(bitacoraCuidadoHogar).values({
          asignacion_id: asigId,
          fecha_registro: fechaDate,
          estado_animo: b.animo,
          apetito: b.apetito,
          observacion_diaria: b.observacion,
          evidencia_foto_url: `https://cdn.sgrh-scz.local/bitacora/${b.asigKey}.jpg`,
        });
      }
    }

    // 3 solicitudes de relevo (Pendiente, EnBusqueda, Reasignado)
    const relevosSeed: ReadonlyArray<{
      asignacionActualKey: string;
      nuevaAsignacionKey: string | null;
      fechaSolicitud: string;
      fechaLimite: string;
      motivo: MotivoRelevoHogar;
      detalle: string;
      estado: EstadoSolicitudRelevo;
    }> = [
      {
        asignacionActualKey: 'asig-luna-h1-rel',
        nuevaAsignacionKey: 'asig-luna-h3',
        fechaSolicitud: '2026-02-20T10:00:00.000Z',
        fechaLimite: '2026-02-26T18:00:00.000Z',
        motivo: MotivoRelevoHogar.Viaje,
        detalle: 'Viaje laboral de la voluntaria fuera de Santa Cruz por 3 semanas.',
        estado: EstadoSolicitudRelevo.Reasignado,
      },
      {
        asignacionActualKey: 'asig-rocky-h1',
        nuevaAsignacionKey: null,
        fechaSolicitud: '2026-05-05T09:00:00.000Z',
        fechaLimite: '2026-05-20T18:00:00.000Z',
        motivo: MotivoRelevoHogar.EmergenciaPersonal,
        detalle: 'Reorganización familiar temporal; requiere hogar con patio cerrado.',
        estado: EstadoSolicitudRelevo.Pendiente,
      },
      {
        asignacionActualKey: 'asig-bruno-h2',
        nuevaAsignacionKey: null,
        fechaSolicitud: '2026-05-02T14:30:00.000Z',
        fechaLimite: '2026-05-30T18:00:00.000Z',
        motivo: MotivoRelevoHogar.FinPlazoAcordado,
        detalle: 'Cumplimiento del plazo inicial de acogida en departamento.',
        estado: EstadoSolicitudRelevo.EnBusqueda,
      },
    ];

    for (const rel of relevosSeed) {
      const asigActualId = asignacionesMap.get(rel.asignacionActualKey)!;
      const nuevaAsigId = rel.nuevaAsignacionKey
        ? asignacionesMap.get(rel.nuevaAsignacionKey)!
        : null;
      const fechaSolDate = isoDate(rel.fechaSolicitud);

      const existe = await db
        .select({ id: solicitudRelevoHogar.id })
        .from(solicitudRelevoHogar)
        .where(
          and(
            eq(solicitudRelevoHogar.asignacion_actual_id, asigActualId),
            eq(solicitudRelevoHogar.fecha_solicitud, fechaSolDate),
          ),
        )
        .limit(1);

      if (existe.length === 0) {
        await db.insert(solicitudRelevoHogar).values({
          asignacion_actual_id: asigActualId,
          fecha_solicitud: fechaSolDate,
          fecha_limite_relevo: isoDate(rel.fechaLimite),
          motivo_relevo: rel.motivo,
          detalle_motivo: rel.detalle,
          estado_solicitud: rel.estado,
          nueva_asignacion_id: nuevaAsigId,
        });
      }
    }

    // =========================================================================
    // 9. VACUNAS/TRATAMIENTOS, ESTERILIZACIONES (13) Y ALTAS MÉDICAS (12)
    // =========================================================================
    const aplicarProtocolos = async (
      animalCodigo: string,
      ordenMax: number,
      vetId: string,
      vetUsuarioId: string,
      fechaBaseIso: string,
    ): Promise<void> => {
      const entry = animalesMap.get(animalCodigo)!;
      const protocolos = (protocolosPorEspecie.get(entry.seed.especie) ?? [])
        .filter((p) => p.tipo_requisito !== TipoRequisitoSanitario.Esterilizacion)
        .filter((p) => p.orden_secuencia <= ordenMax)
        .sort((a, b) => a.orden_secuencia - b.orden_secuencia);

      const baseMs = isoDate(fechaBaseIso).getTime();

      for (const proto of protocolos) {
        const lote = `LOTE-${animalCodigo}-P${proto.orden_secuencia}`;
        const existe = await db
          .select({ id: aplicacionVacunaTratamiento.id })
          .from(aplicacionVacunaTratamiento)
          .where(
            and(
              eq(aplicacionVacunaTratamiento.animal_id, entry.id),
              eq(aplicacionVacunaTratamiento.protocolo_id, proto.id),
              eq(aplicacionVacunaTratamiento.lote_producto, lote),
            ),
          )
          .limit(1);

        if (existe.length === 0) {
          const fechaAplic = new Date(
            baseMs + proto.orden_secuencia * 3 * 86_400_000,
          );
          await db.insert(aplicacionVacunaTratamiento).values({
            animal_id: entry.id,
            protocolo_id: proto.id,
            veterinaria_id: vetId,
            veterinario_usuario_id: vetUsuarioId,
            fecha_aplicacion: fechaAplic,
            fecha_proxima_dosis:
              proto.tipo_requisito === TipoRequisitoSanitario.Vacuna
                ? new Date(fechaAplic.getTime() + 365 * 86_400_000)
                : null,
            lote_producto: lote,
            observaciones: `${proto.nombre_requisito} aplicado sin reacciones adversas.`,
          });
        }
      }
    };

    // Toby (SCZ-2026-0001): todos los protocolos no-esterilización, SIN esterilización (prueba RN-01)
    await aplicarProtocolos('SCZ-2026-0001', 5, vetEquipetrolId, veterinario1.id, '2026-03-03T10:00:00.000Z');
    // En cuarentena / en tratamiento parcial
    await aplicarProtocolos('SCZ-2026-0002', 1, vet4toAnilloId, veterinario2.id, '2026-03-03T11:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0005', 1, vetEquipetrolId, veterinario1.id, '2026-04-21T11:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0006', 2, vetLasPalmasId, veterinario2.id, '2026-04-13T11:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0007', 5, vet4toAnilloId, veterinario1.id, '2026-01-27T10:00:00.000Z');
    // Animales ListoParaAdopcion, EnProcesoAdopcion, Adoptado, CerradoExitoso: esquema completo
    await aplicarProtocolos('SCZ-2026-0008', 5, vetEquipetrolId, veterinario1.id, '2026-01-29T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0009', 5, vet4toAnilloId, veterinario2.id, '2026-02-01T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0010', 4, vetLasPalmasId, veterinario1.id, '2026-02-03T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0011', 4, vetLasPalmasId, veterinario2.id, '2026-02-06T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0012', 5, vetUruboId, veterinario1.id, '2026-02-08T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0013', 5, vetEquipetrolId, veterinario1.id, '2026-01-13T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0014', 4, vet4toAnilloId, veterinario2.id, '2026-01-19T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0015', 5, vetEquipetrolId, veterinario1.id, '2025-12-22T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0016', 5, vetUruboId, veterinario2.id, '2025-12-12T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0017', 4, vetLasPalmasId, veterinario1.id, '2026-03-23T10:00:00.000Z');
    await aplicarProtocolos('SCZ-2026-0018', 5, vetUruboId, veterinario1.id, '2025-09-04T10:00:00.000Z');

    // Registros de esterilización (Toby SCZ-2026-0001 deliberadamente SIN registro para RN-01)
    const esterilizacionesSeed: ReadonlyArray<{
      animalCodigo: string;
      vetId: string;
      vetUsuarioId: string;
      estado: EstadoProcedimientoEsterilizacion;
      fechaCirugia: string | null;
      motivoExencion: string | null;
      fechaCompromiso: string | null;
    }> = [
      {
        animalCodigo: 'SCZ-2026-0006',
        vetId: vetLasPalmasId,
        vetUsuarioId: veterinario2.id,
        estado: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        fechaCirugia: null,
        motivoExencion:
          'Cachorra de 2 meses con peso inferior al mínimo anestésico; cirugía diferida.',
        fechaCompromiso: '2026-10-15',
      },
      {
        animalCodigo: 'SCZ-2026-0007',
        vetId: vet4toAnilloId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-02-12T10:00:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0008',
        vetId: vetEquipetrolId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-02-18T11:00:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0009',
        vetId: vet4toAnilloId,
        vetUsuarioId: veterinario2.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-02-20T09:30:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0010',
        vetId: vetLasPalmasId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-02-22T10:15:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0011',
        vetId: vetLasPalmasId,
        vetUsuarioId: veterinario2.id,
        estado: EstadoProcedimientoEsterilizacion.ExentoPorSalud,
        fechaCirugia: null,
        motivoExencion:
          'Soplo cardíaco grado II detectado en evaluación prequirúrgica; cirugía diferida bajo monitoreo.',
        fechaCompromiso: '2026-09-30',
      },
      {
        animalCodigo: 'SCZ-2026-0012',
        vetId: vetUruboId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-02-25T14:00:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0013',
        vetId: vetEquipetrolId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-02-10T10:30:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0014',
        vetId: vet4toAnilloId,
        vetUsuarioId: veterinario2.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-02-14T11:30:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0015',
        vetId: vetEquipetrolId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-01-20T09:00:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0016',
        vetId: vetUruboId,
        vetUsuarioId: veterinario2.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2026-01-10T15:00:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
      {
        animalCodigo: 'SCZ-2026-0017',
        vetId: vetLasPalmasId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        fechaCirugia: null,
        motivoExencion:
          'Cachorra de 3 meses al momento de adopción; compromiso quirúrgico diferido obligatorio.',
        fechaCompromiso: '2026-06-15',
      },
      {
        animalCodigo: 'SCZ-2026-0018',
        vetId: vetUruboId,
        vetUsuarioId: veterinario1.id,
        estado: EstadoProcedimientoEsterilizacion.Realizada,
        fechaCirugia: '2025-10-05T10:00:00.000Z',
        motivoExencion: null,
        fechaCompromiso: null,
      },
    ];

    for (const est of esterilizacionesSeed) {
      const animalId = animalesMap.get(est.animalCodigo)!.id;
      await db
        .insert(registroEsterilizacion)
        .values({
          animal_id: animalId,
          veterinaria_id: est.vetId,
          veterinario_usuario_id: est.vetUsuarioId,
          fecha_cirugia: est.fechaCirugia ? isoDate(est.fechaCirugia) : null,
          estado_procedimiento: est.estado,
          motivo_exencion_temporal: est.motivoExencion,
          fecha_compromiso_diferido: est.fechaCompromiso,
        })
        .onConflictDoUpdate({
          target: registroEsterilizacion.animal_id,
          set: {
            veterinaria_id: est.vetId,
            veterinario_usuario_id: est.vetUsuarioId,
            fecha_cirugia: est.fechaCirugia ? isoDate(est.fechaCirugia) : null,
            estado_procedimiento: est.estado,
            motivo_exencion_temporal: est.motivoExencion,
            fecha_compromiso_diferido: est.fechaCompromiso,
            actualizado_en: new Date(),
          },
        });
    }

    // Altas médicas (12: 11 vigentes + 1 revocada en Max SCZ-2026-0007 EnTratamiento)
    const altasSeed: ReadonlyArray<{
      animalCodigo: string;
      certificado: string;
      vetUsuarioId: string;
      fechaEmision: string;
      vigente: boolean;
      obs: string;
    }> = [
      {
        animalCodigo: 'SCZ-2026-0007',
        certificado: 'CERT-SCZ-2026-0007',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2026-02-14T16:00:00.000Z',
        vigente: false,
        obs: 'Alta revocada temporalmente por rebrote dermatológico; continúa en tratamiento.',
      },
      {
        animalCodigo: 'SCZ-2026-0008',
        certificado: 'CERT-SCZ-2026-0008',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2026-02-21T16:00:00.000Z',
        vigente: true,
        obs: 'Apta para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0009',
        certificado: 'CERT-SCZ-2026-0009',
        vetUsuarioId: veterinario2.id,
        fechaEmision: '2026-02-23T16:00:00.000Z',
        vigente: true,
        obs: 'Apto para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0010',
        certificado: 'CERT-SCZ-2026-0010',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2026-02-25T16:00:00.000Z',
        vigente: true,
        obs: 'Apta para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0011',
        certificado: 'CERT-SCZ-2026-0011',
        vetUsuarioId: veterinario2.id,
        fechaEmision: '2026-02-27T16:00:00.000Z',
        vigente: true,
        obs: 'Apto con exención formal por salud y seguimiento cardiológico.',
      },
      {
        animalCodigo: 'SCZ-2026-0012',
        certificado: 'CERT-SCZ-2026-0012',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2026-02-28T16:00:00.000Z',
        vigente: true,
        obs: 'Apta para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0013',
        certificado: 'CERT-SCZ-2026-0013',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2026-02-13T16:00:00.000Z',
        vigente: true,
        obs: 'Apto para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0014',
        certificado: 'CERT-SCZ-2026-0014',
        vetUsuarioId: veterinario2.id,
        fechaEmision: '2026-02-17T16:00:00.000Z',
        vigente: true,
        obs: 'Apto para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0015',
        certificado: 'CERT-SCZ-2026-0015',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2026-01-24T16:00:00.000Z',
        vigente: true,
        obs: 'Apta para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0016',
        certificado: 'CERT-SCZ-2026-0016',
        vetUsuarioId: veterinario2.id,
        fechaEmision: '2026-01-14T16:00:00.000Z',
        vigente: true,
        obs: 'Apto para adopción responsable.',
      },
      {
        animalCodigo: 'SCZ-2026-0017',
        certificado: 'CERT-SCZ-2026-0017',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2026-04-12T16:00:00.000Z',
        vigente: true,
        obs: 'Apta con exención etaria (< 4 meses) y compromiso quirúrgico diferido.',
      },
      {
        animalCodigo: 'SCZ-2026-0018',
        certificado: 'CERT-SCZ-2026-0018',
        vetUsuarioId: veterinario1.id,
        fechaEmision: '2025-10-08T16:00:00.000Z',
        vigente: true,
        obs: 'Apto para adopción responsable.',
      },
    ];

    for (const alta of altasSeed) {
      const animalId = animalesMap.get(alta.animalCodigo)!.id;
      await db
        .insert(altaMedicaAdopcion)
        .values({
          animal_id: animalId,
          veterinario_usuario_id: alta.vetUsuarioId,
          fecha_emision: isoDate(alta.fechaEmision),
          codigo_certificado_sanitario: alta.certificado,
          vigente: alta.vigente,
          observaciones_finales: alta.obs,
        })
        .onConflictDoUpdate({
          target: altaMedicaAdopcion.animal_id,
          set: {
            veterinario_usuario_id: alta.vetUsuarioId,
            codigo_certificado_sanitario: alta.certificado,
            vigente: alta.vigente,
            observaciones_finales: alta.obs,
            actualizado_en: new Date(),
          },
        });
    }

    // =========================================================================
    // 10. SOLICITUDES (15, los 8 estados), CUESTIONARIOS (14), VISITAS (8), CONTRATOS (4)
    // =========================================================================
    interface SolicitudSeed {
      codigo: string;
      animalCodigo: string;
      postulanteKey: string;
      estado: EstadoSolicitudAdopcion;
      fechaPostulacion: string;
      asignarEvaluador: boolean;
      esperadoCompatible?: boolean;
      cuestionario?: {
        tipo_vivienda: TipoVivienda;
        es_vivienda_propia: boolean;
        autorizacion_arrendador: boolean;
        tiene_cerramiento: boolean;
        hay_ninos_menores: boolean;
        otras_mascotas_detalle: string | null;
        horas_solo_al_dia: number;
        presupuesto_mensual_estimado: number;
      };
      visita?: {
        fecha_programada: string;
        fecha_realizada: string | null;
        resultado: ResultadoVisitaDomiciliaria | null;
        hallazgos: string | null;
      };
    }

    const solicitudesSeed: ReadonlyArray<SolicitudSeed> = [
      // Bruno (ListoParaAdopcion): 1 Recibida
      {
        codigo: 'SOL-2026-0001',
        animalCodigo: 'SCZ-2026-0009',
        postulanteKey: 'p1',
        estado: EstadoSolicitudAdopcion.Recibida,
        fechaPostulacion: '2026-05-06T10:00:00.000Z',
        asignarEvaluador: false,
      },
      // Nina (ListoParaAdopcion): 1 EnEvaluacionCuestionario + 1 Rechazada RN-03
      {
        codigo: 'SOL-2026-0002',
        animalCodigo: 'SCZ-2026-0010',
        postulanteKey: 'p2',
        estado: EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
        fechaPostulacion: '2026-04-29T11:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 4,
          presupuesto_mensual_estimado: 650,
        },
      },
      {
        codigo: 'SOL-2026-0003',
        animalCodigo: 'SCZ-2026-0010',
        postulanteKey: 'p4',
        estado: EstadoSolicitudAdopcion.Rechazada,
        fechaPostulacion: '2026-04-25T15:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: false,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Departamento,
          es_vivienda_propia: false,
          autorizacion_arrendador: false,
          tiene_cerramiento: false,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 9,
          presupuesto_mensual_estimado: 250,
        },
      },
      // Simón (ListoParaAdopcion): 1 VisitaProgramada + 1 Retirada
      {
        codigo: 'SOL-2026-0004',
        animalCodigo: 'SCZ-2026-0011',
        postulanteKey: 'p3',
        estado: EstadoSolicitudAdopcion.VisitaProgramada,
        fechaPostulacion: '2026-04-22T09:30:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Departamento,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: true,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 5,
          presupuesto_mensual_estimado: 550,
        },
        visita: {
          fecha_programada: '2026-05-18T15:00:00.000Z',
          fecha_realizada: null,
          resultado: null,
          hallazgos: null,
        },
      },
      {
        codigo: 'SOL-2026-0005',
        animalCodigo: 'SCZ-2026-0011',
        postulanteKey: 'p5',
        estado: EstadoSolicitudAdopcion.Retirada,
        fechaPostulacion: '2026-04-18T10:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Quinta,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 4,
          presupuesto_mensual_estimado: 800,
        },
      },
      // Kiara (ListoParaAdopcion): 1 Rechazada RN-03 (niños menores) + 1 VisitaProgramada (Condicionada)
      {
        codigo: 'SOL-2026-0006',
        animalCodigo: 'SCZ-2026-0012',
        postulanteKey: 'p4',
        estado: EstadoSolicitudAdopcion.Rechazada,
        fechaPostulacion: '2026-04-14T16:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: false,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: false,
          autorizacion_arrendador: true,
          tiene_cerramiento: true,
          hay_ninos_menores: true,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 6,
          presupuesto_mensual_estimado: 400,
        },
      },
      {
        codigo: 'SOL-2026-0007',
        animalCodigo: 'SCZ-2026-0012',
        postulanteKey: 'p5',
        estado: EstadoSolicitudAdopcion.VisitaProgramada,
        fechaPostulacion: '2026-04-16T11:30:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Quinta,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 3,
          presupuesto_mensual_estimado: 750,
        },
        visita: {
          fecha_programada: '2026-04-28T10:00:00.000Z',
          fecha_realizada: '2026-04-28T10:45:00.000Z',
          resultado: ResultadoVisitaDomiciliaria.Condicionada,
          hallazgos:
            'Patio amplio y seguro; se solicita reforzar pestillo del portón lateral antes de aprobar.',
        },
      },
      // Thor (EnProcesoAdopcion): 1 Aprobada + 1 CanceladaPorAdopcion (RN-04)
      {
        codigo: 'SOL-2026-0008',
        animalCodigo: 'SCZ-2026-0013',
        postulanteKey: 'p2',
        estado: EstadoSolicitudAdopcion.Aprobada,
        fechaPostulacion: '2026-04-02T09:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 4,
          presupuesto_mensual_estimado: 900,
        },
        visita: {
          fecha_programada: '2026-04-12T10:00:00.000Z',
          fecha_realizada: '2026-04-12T10:40:00.000Z',
          resultado: ResultadoVisitaDomiciliaria.Aprobada,
          hallazgos: 'Muro perimetral de 2.4m, sombra adecuada y zona de descanso techada.',
        },
      },
      {
        codigo: 'SOL-2026-0009',
        animalCodigo: 'SCZ-2026-0013',
        postulanteKey: 'p3',
        estado: EstadoSolicitudAdopcion.CanceladaPorAdopcion,
        fechaPostulacion: '2026-04-04T12:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 6,
          presupuesto_mensual_estimado: 500,
        },
      },
      // Coco (EnProcesoAdopcion): 1 Aprobada
      {
        codigo: 'SOL-2026-0010',
        animalCodigo: 'SCZ-2026-0014',
        postulanteKey: 'p1',
        estado: EstadoSolicitudAdopcion.Aprobada,
        fechaPostulacion: '2026-04-06T14:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Departamento,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 4,
          presupuesto_mensual_estimado: 600,
        },
        visita: {
          fecha_programada: '2026-04-16T15:30:00.000Z',
          fecha_realizada: '2026-04-16T16:10:00.000Z',
          resultado: ResultadoVisitaDomiciliaria.Aprobada,
          hallazgos: 'Ventanas con malla protectora y ambiente enriquecido con rascadores.',
        },
      },
      // Bella (Adoptado): 1 ContratoFirmado + 1 CanceladaPorAdopcion
      {
        codigo: 'SOL-2026-0011',
        animalCodigo: 'SCZ-2026-0015',
        postulanteKey: 'p1',
        estado: EstadoSolicitudAdopcion.ContratoFirmado,
        fechaPostulacion: '2026-03-10T10:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 4,
          presupuesto_mensual_estimado: 700,
        },
        visita: {
          fecha_programada: '2026-03-22T11:00:00.000Z',
          fecha_realizada: '2026-03-22T11:50:00.000Z',
          resultado: ResultadoVisitaDomiciliaria.Aprobada,
          hallazgos: 'Entorno familiar óptimo en Equipetrol.',
        },
      },
      {
        codigo: 'SOL-2026-0012',
        animalCodigo: 'SCZ-2026-0015',
        postulanteKey: 'p4',
        estado: EstadoSolicitudAdopcion.CanceladaPorAdopcion,
        fechaPostulacion: '2026-03-12T16:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 7,
          presupuesto_mensual_estimado: 450,
        },
      },
      // Duque (Adoptado): 1 ContratoFirmado
      {
        codigo: 'SOL-2026-0013',
        animalCodigo: 'SCZ-2026-0016',
        postulanteKey: 'p5',
        estado: EstadoSolicitudAdopcion.ContratoFirmado,
        fechaPostulacion: '2026-02-20T09:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Quinta,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 5,
          presupuesto_mensual_estimado: 850,
        },
        visita: {
          fecha_programada: '2026-03-01T14:00:00.000Z',
          fecha_realizada: '2026-03-01T14:40:00.000Z',
          resultado: ResultadoVisitaDomiciliaria.Aprobada,
          hallazgos: 'Condiciones iniciales aprobadas; comprometen mejora de sombreado.',
        },
      },
      // Mia (Adoptado): 1 ContratoFirmado
      {
        codigo: 'SOL-2026-0014',
        animalCodigo: 'SCZ-2026-0017',
        postulanteKey: 'p3',
        estado: EstadoSolicitudAdopcion.ContratoFirmado,
        fechaPostulacion: '2026-04-15T10:30:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Departamento,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 4,
          presupuesto_mensual_estimado: 550,
        },
        visita: {
          fecha_programada: '2026-04-24T11:00:00.000Z',
          fecha_realizada: '2026-04-24T11:30:00.000Z',
          resultado: ResultadoVisitaDomiciliaria.Aprobada,
          hallazgos: 'Departamento protegido y compromiso firmado de esterilización diferida.',
        },
      },
      // Zeus (CerradoExitoso): 1 ContratoFirmado
      {
        codigo: 'SOL-2026-0015',
        animalCodigo: 'SCZ-2026-0018',
        postulanteKey: 'p2',
        estado: EstadoSolicitudAdopcion.ContratoFirmado,
        fechaPostulacion: '2025-10-09T10:00:00.000Z',
        asignarEvaluador: true,
        esperadoCompatible: true,
        cuestionario: {
          tipo_vivienda: TipoVivienda.Casa,
          es_vivienda_propia: true,
          autorizacion_arrendador: false,
          tiene_cerramiento: true,
          hay_ninos_menores: false,
          otras_mascotas_detalle: 'Ninguna',
          horas_solo_al_dia: 3,
          presupuesto_mensual_estimado: 950,
        },
        visita: {
          fecha_programada: '2025-10-12T10:00:00.000Z',
          fecha_realizada: '2025-10-12T10:45:00.000Z',
          resultado: ResultadoVisitaDomiciliaria.Aprobada,
          hallazgos: 'Vivienda con patio cerrado, césped natural y amplia sombra.',
        },
      },
    ];

    const solicitudesMap = new Map<string, string>();
    for (const s of solicitudesSeed) {
      const animalEntry = animalesMap.get(s.animalCodigo)!;
      const postulanteId = postulantesMap.get(s.postulanteKey)!;

      let puntajeIdoneidad: number | null = null;
      let motivoRechazo: string | null = null;

      if (s.cuestionario) {
        const evalRes = evaluarCompatibilidadAdopcion(
          animalEntry.seed.conducta,
          s.cuestionario,
        );
        if (
          s.esperadoCompatible !== undefined &&
          evalRes.compatible !== s.esperadoCompatible
        ) {
          throw new Error(
            `Desajuste de compatibilidad en ${s.codigo}: esperado ${s.esperadoCompatible}, calculado ${evalRes.compatible} (puntaje ${evalRes.puntaje_idoneidad}).`,
          );
        }
        puntajeIdoneidad = evalRes.puntaje_idoneidad;
        if (s.estado === EstadoSolicitudAdopcion.Rechazada) {
          motivoRechazo = evalRes.motivo_rechazo;
        } else if (s.estado === EstadoSolicitudAdopcion.CanceladaPorAdopcion) {
          motivoRechazo =
            'Cancelada automáticamente al adjudicarse otra solicitud del animal (RN-04).';
        } else if (s.estado === EstadoSolicitudAdopcion.Retirada) {
          motivoRechazo = 'Retirada voluntariamente por el postulante.';
        }
      }

      const [solRow] = await db
        .insert(solicitudAdopcion)
        .values({
          codigo_solicitud: s.codigo,
          animal_id: animalEntry.id,
          postulante_id: postulanteId,
          evaluador_usuario_id: s.asignarEvaluador ? evaluador.id : null,
          fecha_postulacion: isoDate(s.fechaPostulacion),
          puntaje_idoneidad: puntajeIdoneidad,
          estado_solicitud: s.estado,
          motivo_rechazo: motivoRechazo,
        })
        .onConflictDoUpdate({
          target: solicitudAdopcion.codigo_solicitud,
          set: {
            evaluador_usuario_id: s.asignarEvaluador ? evaluador.id : null,
            puntaje_idoneidad: puntajeIdoneidad,
            estado_solicitud: s.estado,
            motivo_rechazo: motivoRechazo,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: solicitudAdopcion.id });

      solicitudesMap.set(s.codigo, solRow.id);

      if (s.cuestionario) {
        await db
          .insert(cuestionarioEvaluacion)
          .values({
            solicitud_id: solRow.id,
            tipo_vivienda: s.cuestionario.tipo_vivienda,
            es_vivienda_propia: s.cuestionario.es_vivienda_propia,
            autorizacion_arrendador: s.cuestionario.autorizacion_arrendador,
            tiene_cerramiento: s.cuestionario.tiene_cerramiento,
            hay_ninos_menores: s.cuestionario.hay_ninos_menores,
            otras_mascotas_detalle: s.cuestionario.otras_mascotas_detalle,
            horas_solo_al_dia: s.cuestionario.horas_solo_al_dia,
            presupuesto_mensual_estimado:
              s.cuestionario.presupuesto_mensual_estimado.toFixed(2),
            puntaje_calculado: puntajeIdoneidad,
          })
          .onConflictDoUpdate({
            target: cuestionarioEvaluacion.solicitud_id,
            set: {
              tipo_vivienda: s.cuestionario.tipo_vivienda,
              es_vivienda_propia: s.cuestionario.es_vivienda_propia,
              autorizacion_arrendador: s.cuestionario.autorizacion_arrendador,
              tiene_cerramiento: s.cuestionario.tiene_cerramiento,
              hay_ninos_menores: s.cuestionario.hay_ninos_menores,
              otras_mascotas_detalle: s.cuestionario.otras_mascotas_detalle,
              horas_solo_al_dia: s.cuestionario.horas_solo_al_dia,
              presupuesto_mensual_estimado:
                s.cuestionario.presupuesto_mensual_estimado.toFixed(2),
              puntaje_calculado: puntajeIdoneidad,
              actualizado_en: new Date(),
            },
          });
      }

      if (s.visita) {
        await db
          .insert(visitaDomiciliariaPrevia)
          .values({
            solicitud_id: solRow.id,
            evaluador_usuario_id: evaluador.id,
            fecha_programada: isoDate(s.visita.fecha_programada),
            fecha_realizada: s.visita.fecha_realizada
              ? isoDate(s.visita.fecha_realizada)
              : null,
            resultado_visita: s.visita.resultado,
            hallazgos_entorno: s.visita.hallazgos,
            evidencia_fotografica_url: s.visita.fecha_realizada
              ? `https://cdn.sgrh-scz.local/visitas/${s.codigo.toLowerCase()}.jpg`
              : null,
          })
          .onConflictDoUpdate({
            target: visitaDomiciliariaPrevia.solicitud_id,
            set: {
              evaluador_usuario_id: evaluador.id,
              fecha_programada: isoDate(s.visita.fecha_programada),
              fecha_realizada: s.visita.fecha_realizada
                ? isoDate(s.visita.fecha_realizada)
                : null,
              resultado_visita: s.visita.resultado,
              hallazgos_entorno: s.visita.hallazgos,
              evidencia_fotografica_url: s.visita.fecha_realizada
                ? `https://cdn.sgrh-scz.local/visitas/${s.codigo.toLowerCase()}.jpg`
                : null,
              actualizado_en: new Date(),
            },
          });
      }
    }

    // 4 Contratos con hash_verificacion_qr SHA-256 determinista
    const contratosSeed: ReadonlyArray<{
      numero: string;
      solicitudCodigo: string;
      fechaFirma: string;
      fechaEntrega: string;
      estado: EstadoContratoAdopcion;
      clausulas: string;
    }> = [
      {
        numero: 'CTR-2026-0001',
        solicitudCodigo: 'SOL-2026-0011',
        fechaFirma: '2026-04-01T15:00:00.000Z',
        fechaEntrega: '2026-04-03',
        estado: EstadoContratoAdopcion.Vigente,
        clausulas:
          'Compromiso de seguimiento en días 30, 90 y 180 y vacunación anual antirrábica en Santa Cruz de la Sierra.',
      },
      {
        numero: 'CTR-2026-0002',
        solicitudCodigo: 'SOL-2026-0013',
        fechaFirma: '2026-03-10T11:00:00.000Z',
        fechaEntrega: '2026-03-12',
        estado: EstadoContratoAdopcion.Vigente,
        clausulas:
          'Compromiso de resguardo bajo sombra, agua potable permanente y verificación presencial periódica.',
      },
      {
        numero: 'CTR-2026-0003',
        solicitudCodigo: 'SOL-2026-0014',
        fechaFirma: '2026-05-01T14:00:00.000Z',
        fechaEntrega: '2026-05-03',
        estado: EstadoContratoAdopcion.Vigente,
        clausulas:
          'Incluye obligación contractual de esterilización diferida (ExentoPorEdad) antes del 2026-06-15.',
      },
      {
        numero: 'CTR-2026-0004',
        solicitudCodigo: 'SOL-2026-0015',
        fechaFirma: '2025-10-15T10:30:00.000Z',
        fechaEntrega: '2025-10-18',
        estado: EstadoContratoAdopcion.FinalizadoExitoso,
        clausulas:
          'Seguimiento completado satisfactoriamente en los tres hitos oficiales sin alertas activas.',
      },
    ];

    const contratosMap = new Map<string, string>();
    const calendarioCtx = createDefaultCalendarioHitosContext();

    for (const ct of contratosSeed) {
      const solicitudId = solicitudesMap.get(ct.solicitudCodigo)!;
      const hashQr = hashQrDeterminista(ct.numero);

      const [ctRow] = await db
        .insert(contratoAdopcionResponsable)
        .values({
          solicitud_id: solicitudId,
          numero_contrato: ct.numero,
          hash_verificacion_qr: hashQr,
          fecha_firma: isoDate(ct.fechaFirma),
          fecha_entrega_animal: ct.fechaEntrega,
          clausulas_especiales: ct.clausulas,
          documento_pdf_url: `/api/contratos/${ct.numero.toLowerCase()}.pdf`,
          estado_contrato: ct.estado,
        })
        .onConflictDoUpdate({
          target: contratoAdopcionResponsable.numero_contrato,
          set: {
            hash_verificacion_qr: hashQr,
            fecha_firma: isoDate(ct.fechaFirma),
            fecha_entrega_animal: ct.fechaEntrega,
            clausulas_especiales: ct.clausulas,
            estado_contrato: ct.estado,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: contratoAdopcionResponsable.id });

      contratosMap.set(ct.numero, ctRow.id);
    }

    // =========================================================================
    // 11. SEGUIMIENTO POST-ADOPCIÓN: 12 HITOS, 6 REPORTES, 4 ALERTAS, 1 REVOCATORIA
    // =========================================================================
    const estadosHitoPorContrato: Record<
      string,
      Record<1 | 2 | 3, EstadoHitoSeguimiento>
    > = {
      'CTR-2026-0001': {
        1: EstadoHitoSeguimiento.Cumplido,
        2: EstadoHitoSeguimiento.Pendiente,
        3: EstadoHitoSeguimiento.Pendiente,
      },
      'CTR-2026-0002': {
        1: EstadoHitoSeguimiento.Cumplido,
        2: EstadoHitoSeguimiento.Atrasado,
        3: EstadoHitoSeguimiento.Pendiente,
      },
      'CTR-2026-0003': {
        1: EstadoHitoSeguimiento.Incumplido,
        2: EstadoHitoSeguimiento.Pendiente,
        3: EstadoHitoSeguimiento.Pendiente,
      },
      'CTR-2026-0004': {
        1: EstadoHitoSeguimiento.Cumplido,
        2: EstadoHitoSeguimiento.Cumplido,
        3: EstadoHitoSeguimiento.Cumplido,
      },
    };

    const hitosMap = new Map<string, string>();
    for (const ct of contratosSeed) {
      const contratoId = contratosMap.get(ct.numero)!;
      const hitosGenerados = calendarioCtx.generarHitos(
        TipoCalendarioHitos.Estandar30_90_180,
        `${ct.fechaEntrega}T00:00:00.000Z`,
      );
      for (const h of hitosGenerados) {
        const estadoHito = estadosHitoPorContrato[ct.numero][h.numero_hito];
        const [hitoRow] = await db
          .insert(calendarioSeguimiento)
          .values({
            contrato_id: contratoId,
            numero_hito: h.numero_hito,
            tipo_verificacion: h.tipo_verificacion,
            fecha_programada: h.fecha_programada,
            fecha_limite_tolerancia: h.fecha_limite_tolerancia,
            estado_hito: estadoHito,
          })
          .onConflictDoUpdate({
            target: [
              calendarioSeguimiento.contrato_id,
              calendarioSeguimiento.numero_hito,
            ],
            set: {
              tipo_verificacion: h.tipo_verificacion,
              fecha_programada: h.fecha_programada,
              fecha_limite_tolerancia: h.fecha_limite_tolerancia,
              estado_hito: estadoHito,
              actualizado_en: new Date(),
            },
          })
          .returning({ id: calendarioSeguimiento.id });

        hitosMap.set(`${ct.numero}-H${h.numero_hito}`, hitoRow.id);
      }
    }

    // 6 reportes de visita post-adopción (cubre Optimo, Aceptable, Deficiente, Critico)
    const reportesVisitaSeed: ReadonlyArray<{
      key: string;
      hitoKey: string;
      fechaEjecucion: string;
      condicion: CondicionFisicaPostAdopcion;
      entorno: EstadoEntornoPostAdopcion;
      carnetAlDia: boolean;
      calificacion: CalificacionGeneralVisita;
      observaciones: string;
    }> = [
      {
        key: 'rep-bella-h1',
        hitoKey: 'CTR-2026-0001-H1',
        fechaEjecucion: '2026-05-03T15:00:00.000Z',
        condicion: CondicionFisicaPostAdopcion.Optima,
        entorno: EstadoEntornoPostAdopcion.Adecuado,
        carnetAlDia: true,
        calificacion: CalificacionGeneralVisita.Optimo,
        observaciones: 'Bella se encuentra alegre, con peso ideal y carnet al día.',
      },
      {
        key: 'rep-duque-h1',
        hitoKey: 'CTR-2026-0002-H1',
        fechaEjecucion: '2026-04-12T16:30:00.000Z',
        condicion: CondicionFisicaPostAdopcion.Deficiente,
        entorno: EstadoEntornoPostAdopcion.Inadecuado,
        carnetAlDia: false,
        calificacion: CalificacionGeneralVisita.Deficiente,
        observaciones:
          'Se observó falta de refugio techado contra lluvia y refuerzo sanitario pendiente.',
      },
      {
        key: 'rep-mia-h1',
        hitoKey: 'CTR-2026-0003-H1',
        fechaEjecucion: '2026-06-03T14:00:00.000Z',
        condicion: CondicionFisicaPostAdopcion.Critica,
        entorno: EstadoEntornoPostAdopcion.Riesgoso,
        carnetAlDia: false,
        calificacion: CalificacionGeneralVisita.Critico,
        observaciones:
          'Se detectó incumplimiento del cuidado básico y demora grave en control veterinario.',
      },
      {
        key: 'rep-zeus-h1',
        hitoKey: 'CTR-2026-0004-H1',
        fechaEjecucion: '2025-11-17T11:00:00.000Z',
        condicion: CondicionFisicaPostAdopcion.Optima,
        entorno: EstadoEntornoPostAdopcion.Adecuado,
        carnetAlDia: true,
        calificacion: CalificacionGeneralVisita.Optimo,
        observaciones: 'Adaptación excelente al hogar y familia.',
      },
      {
        key: 'rep-zeus-h2',
        hitoKey: 'CTR-2026-0004-H2',
        fechaEjecucion: '2026-01-16T15:00:00.000Z',
        condicion: CondicionFisicaPostAdopcion.Buena,
        entorno: EstadoEntornoPostAdopcion.ConObservaciones,
        carnetAlDia: true,
        calificacion: CalificacionGeneralVisita.Aceptable,
        observaciones: 'Se recomendó reforzar sombreado lateral en horas pico de calor.',
      },
      {
        key: 'rep-zeus-h3',
        hitoKey: 'CTR-2026-0004-H3',
        fechaEjecucion: '2026-04-16T10:30:00.000Z',
        condicion: CondicionFisicaPostAdopcion.Optima,
        entorno: EstadoEntornoPostAdopcion.Adecuado,
        carnetAlDia: true,
        calificacion: CalificacionGeneralVisita.Optimo,
        observaciones: 'Observación previa subsanada; cierre exitoso aprobado.',
      },
    ];

    const reportesVisitaMap = new Map<string, string>();
    for (const rv of reportesVisitaSeed) {
      const hitoId = hitosMap.get(rv.hitoKey)!;
      const [row] = await db
        .insert(reporteVisitaPostAdopcion)
        .values({
          calendario_seguimiento_id: hitoId,
          evaluador_usuario_id: evaluador.id,
          fecha_ejecucion: isoDate(rv.fechaEjecucion),
          condicion_fisica: rv.condicion,
          estado_entorno: rv.entorno,
          carnet_vacunas_al_dia: rv.carnetAlDia,
          calificacion_general: rv.calificacion,
          observaciones: rv.observaciones,
          evidencia_url: `https://cdn.sgrh-scz.local/seguimiento/${rv.key}.jpg`,
        })
        .onConflictDoUpdate({
          target: reporteVisitaPostAdopcion.calendario_seguimiento_id,
          set: {
            evaluador_usuario_id: evaluador.id,
            fecha_ejecucion: isoDate(rv.fechaEjecucion),
            condicion_fisica: rv.condicion,
            estado_entorno: rv.entorno,
            carnet_vacunas_al_dia: rv.carnetAlDia,
            calificacion_general: rv.calificacion,
            observaciones: rv.observaciones,
            evidencia_url: `https://cdn.sgrh-scz.local/seguimiento/${rv.key}.jpg`,
            actualizado_en: new Date(),
          },
        })
        .returning({ id: reporteVisitaPostAdopcion.id });
      reportesVisitaMap.set(rv.key, row.id);
    }

    // 4 Alertas de riesgo de bienestar (todos los orígenes y estados)
    const alertasSeed: ReadonlyArray<{
      key: string;
      contratoNumero: string;
      reporteVisitaKey: string | null;
      fechaGeneracion: string;
      origen: OrigenAlertaBienestar;
      severidad: SeveridadAlerta;
      descripcion: string;
      estado: EstadoAlertaBienestar;
      resolucion: string | null;
    }> = [
      {
        key: 'alerta-duque-deficiente',
        contratoNumero: 'CTR-2026-0002',
        reporteVisitaKey: 'rep-duque-h1',
        fechaGeneracion: '2026-04-12T18:00:00.000Z',
        origen: OrigenAlertaBienestar.CalificacionDeficiente,
        severidad: SeveridadAlerta.Alta,
        descripcion:
          'Visita post-adopción con calificación general Deficiente: falta de refugio adecuado y vacunas pendientes.',
        estado: EstadoAlertaBienestar.EscaladaRevocatoria,
        resolucion: null,
      },
      {
        key: 'alerta-duque-atraso',
        contratoNumero: 'CTR-2026-0002',
        reporteVisitaKey: null,
        fechaGeneracion: '2026-06-19T12:00:00.000Z',
        origen: OrigenAlertaBienestar.AtrasoHito,
        severidad: SeveridadAlerta.Alta,
        descripcion:
          'Hito de seguimiento 2 (Día 90) con atraso superior a la tolerancia de 7 días.',
        estado: EstadoAlertaBienestar.EnInvestigacion,
        resolucion: null,
      },
      {
        key: 'alerta-mia-esterilizacion',
        contratoNumero: 'CTR-2026-0003',
        reporteVisitaKey: null,
        fechaGeneracion: '2026-06-16T08:00:00.000Z',
        origen: OrigenAlertaBienestar.IncumplimientoEsterilizacion,
        severidad: SeveridadAlerta.Alta,
        descripcion:
          'Incumplimiento del compromiso de esterilización diferida vencido el 2026-06-15 (RN-01 / RN-05).',
        estado: EstadoAlertaBienestar.Abierta,
        resolucion: null,
      },
      {
        key: 'alerta-zeus-denuncia',
        contratoNumero: 'CTR-2026-0004',
        reporteVisitaKey: null,
        fechaGeneracion: '2026-02-05T14:00:00.000Z',
        origen: OrigenAlertaBienestar.DenunciaExterna,
        severidad: SeveridadAlerta.Critica,
        descripcion:
          'Denuncia externa recibida: reporte vecinal sobre posible ausencia prolongada del adoptante.',
        estado: EstadoAlertaBienestar.Resuelta,
        resolucion:
          'Inspección verificó cuidado permanente por familiar autorizado; condiciones óptimas confirmadas.',
      },
    ];

    const alertasMap = new Map<string, string>();
    for (const al of alertasSeed) {
      const contratoId = contratosMap.get(al.contratoNumero)!;
      const repId = al.reporteVisitaKey
        ? reportesVisitaMap.get(al.reporteVisitaKey)!
        : null;
      const fechaGen = isoDate(al.fechaGeneracion);

      const existente = await db
        .select({ id: alertaRiesgoBienestar.id })
        .from(alertaRiesgoBienestar)
        .where(
          and(
            eq(alertaRiesgoBienestar.contrato_id, contratoId),
            eq(alertaRiesgoBienestar.origen_alerta, al.origen),
            eq(alertaRiesgoBienestar.fecha_generacion, fechaGen),
          ),
        )
        .limit(1);

      if (existente.length > 0) {
        alertasMap.set(al.key, existente[0].id);
      } else {
        const [creada] = await db
          .insert(alertaRiesgoBienestar)
          .values({
            contrato_id: contratoId,
            reporte_visita_id: repId,
            fecha_generacion: fechaGen,
            origen_alerta: al.origen,
            severidad: al.severidad,
            descripcion_riesgo: al.descripcion,
            estado_alerta: al.estado,
            resolucion_tomada: al.resolucion,
          })
          .returning({ id: alertaRiesgoBienestar.id });
        alertasMap.set(al.key, creada.id);
      }
    }

    // 1 Expediente de revocatoria (Abierto)
    await db
      .insert(expedienteRevocatoriaRescate)
      .values({
        contrato_id: contratosMap.get('CTR-2026-0002')!,
        alerta_origen_id: alertasMap.get('alerta-duque-deficiente')!,
        codigo_expediente: 'EXP-2026-0001',
        fecha_apertura: isoDate('2026-04-20T14:00:00.000Z'),
        causal_revocatoria: CausalRevocatoria.CondicionesInadecuadas,
        estado_expediente: EstadoExpedienteRevocatoria.Abierto,
      })
      .onConflictDoUpdate({
        target: expedienteRevocatoriaRescate.codigo_expediente,
        set: {
          causal_revocatoria: CausalRevocatoria.CondicionesInadecuadas,
          estado_expediente: EstadoExpedienteRevocatoria.Abierto,
          actualizado_en: new Date(),
        },
      });

    // =========================================================================
    // RESUMEN DE CONTEOS REALES EN LAS 25 TABLAS (SIN CONTRASEÑAS)
    // =========================================================================
    const [
      [nUsuario],
      [nReporteRescate],
      [nAnimal],
      [nFicha],
      [nEvalConductual],
      [nHistorial],
      [nHogar],
      [nCapacidad],
      [nAsignacion],
      [nBitacora],
      [nRelevo],
      [nVeterinaria],
      [nProtocolo],
      [nVacuna],
      [nEsterilizacion],
      [nAlta],
      [nPostulante],
      [nSolicitud],
      [nCuestionario],
      [nVisitaPrevia],
      [nContrato],
      [nCalendario],
      [nReporteVisita],
      [nAlerta],
      [nRevocatoria],
    ] = await Promise.all([
      db.select({ total: count() }).from(usuario),
      db.select({ total: count() }).from(reporteRescate),
      db.select({ total: count() }).from(animalRescatado),
      db.select({ total: count() }).from(fichaIdentificacion),
      db.select({ total: count() }).from(evaluacionConductual),
      db.select({ total: count() }).from(historialEstadoAnimal),
      db.select({ total: count() }).from(voluntarioHogarPaso),
      db.select({ total: count() }).from(capacidadHogar),
      db.select({ total: count() }).from(asignacionHogarTemporal),
      db.select({ total: count() }).from(bitacoraCuidadoHogar),
      db.select({ total: count() }).from(solicitudRelevoHogar),
      db.select({ total: count() }).from(veterinariaAliada),
      db.select({ total: count() }).from(protocoloSanitarioEspecie),
      db.select({ total: count() }).from(aplicacionVacunaTratamiento),
      db.select({ total: count() }).from(registroEsterilizacion),
      db.select({ total: count() }).from(altaMedicaAdopcion),
      db.select({ total: count() }).from(postulanteAdoptante),
      db.select({ total: count() }).from(solicitudAdopcion),
      db.select({ total: count() }).from(cuestionarioEvaluacion),
      db.select({ total: count() }).from(visitaDomiciliariaPrevia),
      db.select({ total: count() }).from(contratoAdopcionResponsable),
      db.select({ total: count() }).from(calendarioSeguimiento),
      db.select({ total: count() }).from(reporteVisitaPostAdopcion),
      db.select({ total: count() }).from(alertaRiesgoBienestar),
      db.select({ total: count() }).from(expedienteRevocatoriaRescate),
    ]);

    console.info(
      JSON.stringify(
        {
          status: 'seed_completado',
          resumen: {
            usuario: nUsuario.total,
            reporte_rescate: nReporteRescate.total,
            animal_rescatado: nAnimal.total,
            ficha_identificacion: nFicha.total,
            evaluacion_conductual: nEvalConductual.total,
            historial_estado_animal: nHistorial.total,
            voluntario_hogar_paso: nHogar.total,
            capacidad_hogar: nCapacidad.total,
            asignacion_hogar_temporal: nAsignacion.total,
            bitacora_cuidado_hogar: nBitacora.total,
            solicitud_relevo_hogar: nRelevo.total,
            veterinaria_aliada: nVeterinaria.total,
            protocolo_sanitario_especie: nProtocolo.total,
            aplicacion_vacuna_tratamiento: nVacuna.total,
            registro_esterilizacion: nEsterilizacion.total,
            alta_medica_adopcion: nAlta.total,
            postulante_adoptante: nPostulante.total,
            solicitud_adopcion: nSolicitud.total,
            cuestionario_evaluacion: nCuestionario.total,
            visita_domiciliaria_previa: nVisitaPrevia.total,
            contrato_adopcion_responsable: nContrato.total,
            calendario_seguimiento: nCalendario.total,
            reporte_visita_post_adopcion: nReporteVisita.total,
            alerta_riesgo_bienestar: nAlerta.total,
            expediente_revocatoria_rescate: nRevocatoria.total,
            zonas_catalogo_scz: ZONAS_SANTA_CRUZ.length,
          },
          hashes_qr_sembrados: contratosSeed.map((c) => ({
            numero_contrato: c.numero,
            estado_contrato: c.estado,
            hash_verificacion_qr: hashQrDeterminista(c.numero),
          })),
        },
        null,
        2,
      ),
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Error ejecutando seed SGRH-SCZ:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
