import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// =============================================================================
// 30 ENUMERACIONES DE DOMINIO (SGRH-SCZ)
// =============================================================================

export const rolUsuarioEnum = pgEnum('rol_usuario', [
  'AdministradorRefugio',
  'CoordinadorRescatesHogares',
  'MedicoVeterinarioAliado',
  'EvaluadorAdopciones',
  'VoluntarioHogarTemporal',
  'PostulanteAdoptante',
]);

export const urgenciaRescateEnum = pgEnum('urgencia_rescate', [
  'Baja',
  'Media',
  'Alta',
  'Critica',
]);

export const estadoReporteRescateEnum = pgEnum('estado_reporte_rescate', [
  'Pendiente',
  'EnAtencion',
  'Rescatado',
  'CerradoSinHallazgo',
  'Cancelado',
]);

export const especieAnimalEnum = pgEnum('especie_animal', ['Perro', 'Gato']);

export const sexoAnimalEnum = pgEnum('sexo_animal', [
  'Macho',
  'Hembra',
  'Desconocido',
]);

export const tamanoAnimalEnum = pgEnum('tamano_animal', [
  'Pequeno',
  'Mediano',
  'Grande',
]);

export const estadoAnimalEnum = pgEnum('estado_animal', [
  'Reportado',
  'EnCuarentena',
  'EnTratamiento',
  'ListoParaAdopcion',
  'EnProcesoAdopcion',
  'Adoptado',
  'CerradoExitoso',
]);

export const tipoViviendaEnum = pgEnum('tipo_vivienda', [
  'Casa',
  'Departamento',
  'Quinta',
  'Otro',
]);

export const estadoHabilitacionHogarEnum = pgEnum('estado_habilitacion_hogar', [
  'Activo',
  'Pausado',
  'Suspendido',
]);

export const estadoAsignacionHogarEnum = pgEnum('estado_asignacion_hogar', [
  'Activa',
  'Finalizada',
  'Relevada',
  'Cancelada',
]);

export const estadoAnimoAnimalEnum = pgEnum('estado_animo_animal', [
  'Optimo',
  'Tranquilo',
  'Ansioso',
  'Decaido',
  'Agresivo',
]);

export const nivelApetitoEnum = pgEnum('nivel_apetito', [
  'Normal',
  'Aumentado',
  'Disminuido',
  'Nulo',
]);

export const motivoRelevoHogarEnum = pgEnum('motivo_relevo_hogar', [
  'Viaje',
  'EmergenciaPersonal',
  'IncompatibilidadConductual',
  'FinPlazoAcordado',
  'CambioSaludAnimal',
  'Otro',
]);

export const estadoSolicitudRelevoEnum = pgEnum('estado_solicitud_relevo', [
  'Pendiente',
  'EnBusqueda',
  'Reasignado',
  'Cancelado',
]);

export const tipoRequisitoSanitarioEnum = pgEnum('tipo_requisito_sanitario', [
  'Vacuna',
  'Desparasitacion',
  'ExamenClinico',
  'Esterilizacion',
]);

export const estadoProcedimientoEsterilizacionEnum = pgEnum(
  'estado_procedimiento_esterilizacion',
  ['Realizada', 'ExentoPorEdad', 'ExentoPorSalud'],
);

export const estadoPostulanteEnum = pgEnum('estado_postulante', [
  'Activo',
  'Observado',
  'Suspendido',
]);

export const estadoSolicitudAdopcionEnum = pgEnum('estado_solicitud_adopcion', [
  'Recibida',
  'EnEvaluacionCuestionario',
  'VisitaProgramada',
  'Aprobada',
  'ContratoFirmado',
  'Rechazada',
  'CanceladaPorAdopcion',
  'Retirada',
]);

export const resultadoVisitaDomiciliariaEnum = pgEnum(
  'resultado_visita_domiciliaria',
  ['Aprobada', 'Condicionada', 'Rechazada'],
);

export const estadoContratoAdopcionEnum = pgEnum('estado_contrato_adopcion', [
  'Vigente',
  'FinalizadoExitoso',
  'Revocado',
]);

export const tipoVerificacionSeguimientoEnum = pgEnum(
  'tipo_verificacion_seguimiento',
  ['VisitaPresencial', 'Videollamada', 'ReporteFotografico'],
);

export const estadoHitoSeguimientoEnum = pgEnum('estado_hito_seguimiento', [
  'Pendiente',
  'Cumplido',
  'Atrasado',
  'Incumplido',
  'Cancelado',
]);

export const condicionFisicaPostAdopcionEnum = pgEnum(
  'condicion_fisica_post_adopcion',
  ['Optima', 'Buena', 'Regular', 'Deficiente', 'Critica'],
);

export const estadoEntornoPostAdopcionEnum = pgEnum(
  'estado_entorno_post_adopcion',
  ['Adecuado', 'ConObservaciones', 'Inadecuado', 'Riesgoso'],
);

export const calificacionGeneralVisitaEnum = pgEnum(
  'calificacion_general_visita',
  ['Optimo', 'Aceptable', 'Deficiente', 'Critico'],
);

export const origenAlertaBienestarEnum = pgEnum('origen_alerta_bienestar', [
  'AtrasoHito',
  'CalificacionDeficiente',
  'DenunciaExterna',
  'IncumplimientoEsterilizacion',
]);

export const severidadAlertaEnum = pgEnum('severidad_alerta', [
  'Baja',
  'Media',
  'Alta',
  'Critica',
]);

export const estadoAlertaBienestarEnum = pgEnum('estado_alerta_bienestar', [
  'Abierta',
  'EnInvestigacion',
  'Resuelta',
  'EscaladaRevocatoria',
]);

export const causalRevocatoriaEnum = pgEnum('causal_revocatoria', [
  'Maltrato',
  'Abandono',
  'IncumplimientoSeguimiento',
  'IncumplimientoEsterilizacion',
  'EntregaATerceros',
  'CondicionesInadecuadas',
]);

export const estadoExpedienteRevocatoriaEnum = pgEnum(
  'estado_expediente_revocatoria',
  ['Abierto', 'EnEjecucion', 'Ejecutada', 'CerradoSinEfecto'],
);

// =============================================================================
// ENTIDAD TRANSVERSAL DE SEGURIDAD Y RBAC
// =============================================================================

export const usuario = pgTable('usuario', {
  id: uuid('id').defaultRandom().primaryKey(),
  nombre_completo: varchar('nombre_completo', { length: 150 }).notNull(),
  email: varchar('email', { length: 180 }).notNull().unique(),
  password_hash: varchar('password_hash', { length: 255 }).notNull(),
  rol: rolUsuarioEnum('rol').notNull(),
  activo: boolean('activo').default(true).notNull(),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

// =============================================================================
// MÓDULO 1: RESCATE, IDENTIFICACIÓN Y TRAZABILIDAD DEL ANIMAL
// =============================================================================

export const reporteRescate = pgTable('reporte_rescate', {
  id: uuid('id').defaultRandom().primaryKey(),
  codigo_reporte: varchar('codigo_reporte', { length: 30 }).notNull().unique(),
  fecha_hora_reporte: timestamp('fecha_hora_reporte', {
    precision: 3,
    mode: 'date',
  })
    .defaultNow()
    .notNull(),
  zona_ubicacion: varchar('zona_ubicacion', { length: 120 }).notNull(),
  latitud: numeric('latitud', { precision: 9, scale: 6 }),
  longitud: numeric('longitud', { precision: 9, scale: 6 }),
  descripcion_situacion: text('descripcion_situacion').notNull(),
  urgencia: urgenciaRescateEnum('urgencia').notNull(),
  estado_reporte: estadoReporteRescateEnum('estado_reporte')
    .default('Pendiente')
    .notNull(),
  foto_inicial_url: varchar('foto_inicial_url', { length: 500 }),
  registrado_por_id: uuid('registrado_por_id')
    .notNull()
    .references(() => usuario.id, { onDelete: 'restrict' }),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const animalRescatado = pgTable(
  'animal_rescatado',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    codigo_unico_animal: varchar('codigo_unico_animal', { length: 20 })
      .notNull()
      .unique(),
    nombre_temporal: varchar('nombre_temporal', { length: 100 }).notNull(),
    especie: especieAnimalEnum('especie').notNull(),
    raza_mestizaje: varchar('raza_mestizaje', { length: 100 }).notNull(),
    sexo: sexoAnimalEnum('sexo').notNull(),
    edad_estimada_meses: integer('edad_estimada_meses').notNull(),
    tamano: tamanoAnimalEnum('tamano').notNull(),
    estado_actual: estadoAnimalEnum('estado_actual')
      .default('Reportado')
      .notNull(),
    fecha_ingreso: timestamp('fecha_ingreso', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    reporte_rescate_id: uuid('reporte_rescate_id')
      .notNull()
      .references(() => reporteRescate.id, { onDelete: 'restrict' }),
    version: integer('version').default(1).notNull(),
    eliminado_en: timestamp('eliminado_en', { precision: 3, mode: 'date' }),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_animal_rescatado_estado_actual').on(t.estado_actual),
    index('idx_animal_rescatado_especie_estado').on(t.especie, t.estado_actual),
  ],
);

export const fichaIdentificacion = pgTable('ficha_identificacion', {
  id: uuid('id').defaultRandom().primaryKey(),
  animal_id: uuid('animal_id')
    .notNull()
    .unique()
    .references(() => animalRescatado.id, { onDelete: 'restrict' }),
  color_pelaje: varchar('color_pelaje', { length: 100 }).notNull(),
  senas_particulares: text('senas_particulares').notNull(),
  peso_ingreso_kg: numeric('peso_ingreso_kg', { precision: 5, scale: 2 }),
  numero_microchip: varchar('numero_microchip', { length: 64 }).unique(),
  foto_principal_url: varchar('foto_principal_url', { length: 500 }).notNull(),
  observaciones_fisicas: text('observaciones_fisicas'),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const evaluacionConductual = pgTable(
  'evaluacion_conductual',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    animal_id: uuid('animal_id')
      .notNull()
      .references(() => animalRescatado.id, { onDelete: 'restrict' }),
    fecha_evaluacion: timestamp('fecha_evaluacion', {
      precision: 3,
      mode: 'date',
    })
      .defaultNow()
      .notNull(),
    nivel_energia: integer('nivel_energia').notNull(),
    apto_con_perros: boolean('apto_con_perros').notNull(),
    apto_con_gatos: boolean('apto_con_gatos').notNull(),
    apto_con_ninos: boolean('apto_con_ninos').notNull(),
    requiere_patio_cerrado: boolean('requiere_patio_cerrado').notNull(),
    observaciones_conducta: text('observaciones_conducta'),
    evaluador_id: uuid('evaluador_id')
      .notNull()
      .references(() => usuario.id, { onDelete: 'restrict' }),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_evaluacion_conductual_animal_fecha').on(
      t.animal_id,
      t.fecha_evaluacion,
    ),
  ],
);

export const historialEstadoAnimal = pgTable(
  'historial_estado_animal',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    animal_id: uuid('animal_id')
      .notNull()
      .references(() => animalRescatado.id, { onDelete: 'restrict' }),
    estado_anterior: estadoAnimalEnum('estado_anterior'),
    estado_nuevo: estadoAnimalEnum('estado_nuevo').notNull(),
    fecha_cambio: timestamp('fecha_cambio', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    motivo_cambio: text('motivo_cambio').notNull(),
    usuario_responsable_id: uuid('usuario_responsable_id')
      .notNull()
      .references(() => usuario.id, { onDelete: 'restrict' }),
  },
  (t) => [
    index('idx_historial_estado_animal_fecha').on(t.animal_id, t.fecha_cambio),
  ],
);

// =============================================================================
// MÓDULO 2: RED DE HOGARES TEMPORALES Y RELEVOS
// =============================================================================

export const voluntarioHogarPaso = pgTable(
  'voluntario_hogar_paso',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    usuario_id: uuid('usuario_id')
      .notNull()
      .unique()
      .references(() => usuario.id, { onDelete: 'restrict' }),
    ci_documento: varchar('ci_documento', { length: 30 }).notNull().unique(),
    telefono_contacto: varchar('telefono_contacto', { length: 30 }).notNull(),
    zona_domicilio: varchar('zona_domicilio', { length: 120 }).notNull(),
    tipo_vivienda: tipoViviendaEnum('tipo_vivienda').notNull(),
    tiene_patio_cerrado: boolean('tiene_patio_cerrado').notNull(),
    estado_habilitacion: estadoHabilitacionHogarEnum('estado_habilitacion')
      .default('Activo')
      .notNull(),
    fecha_alta: timestamp('fecha_alta', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_voluntario_hogar_estado').on(t.estado_habilitacion)],
);

export const capacidadHogar = pgTable(
  'capacidad_hogar',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    voluntario_hogar_id: uuid('voluntario_hogar_id')
      .notNull()
      .unique()
      .references(() => voluntarioHogarPaso.id, { onDelete: 'restrict' }),
    capacidad_maxima_total: integer('capacidad_maxima_total').notNull(),
    cupos_ocupados_actuales: integer('cupos_ocupados_actuales')
      .default(0)
      .notNull(),
    acepta_perros: boolean('acepta_perros').default(true).notNull(),
    acepta_gatos: boolean('acepta_gatos').default(false).notNull(),
    acepta_cuarentena: boolean('acepta_cuarentena').default(false).notNull(),
    acepta_cachorros: boolean('acepta_cachorros').default(true).notNull(),
    version: integer('version').default(1).notNull(),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_capacidad_hogar_filtros').on(
      t.acepta_perros,
      t.acepta_gatos,
      t.acepta_cuarentena,
    ),
  ],
);

export const asignacionHogarTemporal = pgTable(
  'asignacion_hogar_temporal',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    animal_id: uuid('animal_id')
      .notNull()
      .references(() => animalRescatado.id, { onDelete: 'restrict' }),
    voluntario_hogar_id: uuid('voluntario_hogar_id')
      .notNull()
      .references(() => voluntarioHogarPaso.id, { onDelete: 'restrict' }),
    fecha_inicio: timestamp('fecha_inicio', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    fecha_fin_estimada: timestamp('fecha_fin_estimada', {
      precision: 3,
      mode: 'date',
    }),
    fecha_fin_real: timestamp('fecha_fin_real', { precision: 3, mode: 'date' }),
    estado_asignacion: estadoAsignacionHogarEnum('estado_asignacion')
      .default('Activa')
      .notNull(),
    notas_entrega: text('notas_entrega'),
    version: integer('version').default(1).notNull(),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_asignacion_hogar_voluntario_estado').on(
      t.voluntario_hogar_id,
      t.estado_asignacion,
    ),
  ],
);

export const bitacoraCuidadoHogar = pgTable(
  'bitacora_cuidado_hogar',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    asignacion_id: uuid('asignacion_id')
      .notNull()
      .references(() => asignacionHogarTemporal.id, { onDelete: 'restrict' }),
    fecha_registro: timestamp('fecha_registro', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    estado_animo: estadoAnimoAnimalEnum('estado_animo').notNull(),
    apetito: nivelApetitoEnum('apetito').notNull(),
    observacion_diaria: text('observacion_diaria').notNull(),
    evidencia_foto_url: varchar('evidencia_foto_url', { length: 500 }),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_bitacora_cuidado_asignacion_fecha').on(
      t.asignacion_id,
      t.fecha_registro,
    ),
  ],
);

export const solicitudRelevoHogar = pgTable('solicitud_relevo_hogar', {
  id: uuid('id').defaultRandom().primaryKey(),
  asignacion_actual_id: uuid('asignacion_actual_id')
    .notNull()
    .references(() => asignacionHogarTemporal.id, { onDelete: 'restrict' }),
  fecha_solicitud: timestamp('fecha_solicitud', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  fecha_limite_relevo: timestamp('fecha_limite_relevo', {
    precision: 3,
    mode: 'date',
  }).notNull(),
  motivo_relevo: motivoRelevoHogarEnum('motivo_relevo').notNull(),
  detalle_motivo: text('detalle_motivo').notNull(),
  estado_solicitud: estadoSolicitudRelevoEnum('estado_solicitud')
    .default('Pendiente')
    .notNull(),
  nueva_asignacion_id: uuid('nueva_asignacion_id').references(
    () => asignacionHogarTemporal.id,
    { onDelete: 'restrict' },
  ),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

// =============================================================================
// MÓDULO 3: PROTOCOLOS SANITARIOS, ESTERILIZACIÓN Y ALTA MÉDICA
// =============================================================================

export const veterinariaAliada = pgTable('veterinaria_aliada', {
  id: uuid('id').defaultRandom().primaryKey(),
  nombre_clinica: varchar('nombre_clinica', { length: 150 }).notNull(),
  nit_registro: varchar('nit_registro', { length: 40 }).notNull().unique(),
  direccion: varchar('direccion', { length: 250 }).notNull(),
  telefono_emergencia: varchar('telefono_emergencia', { length: 30 }).notNull(),
  convenio_activo: boolean('convenio_activo').default(true).notNull(),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const protocoloSanitarioEspecie = pgTable(
  'protocolo_sanitario_especie',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    especie: especieAnimalEnum('especie').notNull(),
    nombre_requisito: varchar('nombre_requisito', { length: 120 }).notNull(),
    tipo_requisito: tipoRequisitoSanitarioEnum('tipo_requisito').notNull(),
    edad_minima_meses: integer('edad_minima_meses').default(0).notNull(),
    es_obligatorio_adopcion: boolean('es_obligatorio_adopcion')
      .default(true)
      .notNull(),
    orden_secuencia: integer('orden_secuencia').notNull(),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    unique('uq_protocolo_especie_nombre').on(t.especie, t.nombre_requisito),
  ],
);

export const aplicacionVacunaTratamiento = pgTable(
  'aplicacion_vacuna_tratamiento',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    animal_id: uuid('animal_id')
      .notNull()
      .references(() => animalRescatado.id, { onDelete: 'restrict' }),
    protocolo_id: uuid('protocolo_id')
      .notNull()
      .references(() => protocoloSanitarioEspecie.id, {
        onDelete: 'restrict',
      }),
    veterinaria_id: uuid('veterinaria_id')
      .notNull()
      .references(() => veterinariaAliada.id, { onDelete: 'restrict' }),
    veterinario_usuario_id: uuid('veterinario_usuario_id')
      .notNull()
      .references(() => usuario.id, { onDelete: 'restrict' }),
    fecha_aplicacion: timestamp('fecha_aplicacion', {
      precision: 3,
      mode: 'date',
    }).notNull(),
    fecha_proxima_dosis: timestamp('fecha_proxima_dosis', {
      precision: 3,
      mode: 'date',
    }),
    lote_producto: varchar('lote_producto', { length: 80 }),
    observaciones: text('observaciones'),
    eliminado_en: timestamp('eliminado_en', { precision: 3, mode: 'date' }),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_aplicacion_sanitaria_animal_protocolo').on(
      t.animal_id,
      t.protocolo_id,
    ),
  ],
);

export const registroEsterilizacion = pgTable('registro_esterilizacion', {
  id: uuid('id').defaultRandom().primaryKey(),
  animal_id: uuid('animal_id')
    .notNull()
    .unique()
    .references(() => animalRescatado.id, { onDelete: 'restrict' }),
  veterinaria_id: uuid('veterinaria_id')
    .notNull()
    .references(() => veterinariaAliada.id, { onDelete: 'restrict' }),
  veterinario_usuario_id: uuid('veterinario_usuario_id')
    .notNull()
    .references(() => usuario.id, { onDelete: 'restrict' }),
  fecha_cirugia: timestamp('fecha_cirugia', { precision: 3, mode: 'date' }),
  estado_procedimiento: estadoProcedimientoEsterilizacionEnum(
    'estado_procedimiento',
  ).notNull(),
  motivo_exencion_temporal: text('motivo_exencion_temporal'),
  fecha_compromiso_diferido: date('fecha_compromiso_diferido', {
    mode: 'string',
  }),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const altaMedicaAdopcion = pgTable('alta_medica_adopcion', {
  id: uuid('id').defaultRandom().primaryKey(),
  animal_id: uuid('animal_id')
    .notNull()
    .unique()
    .references(() => animalRescatado.id, { onDelete: 'restrict' }),
  veterinario_usuario_id: uuid('veterinario_usuario_id')
    .notNull()
    .references(() => usuario.id, { onDelete: 'restrict' }),
  fecha_emision: timestamp('fecha_emision', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  codigo_certificado_sanitario: varchar('codigo_certificado_sanitario', {
    length: 40,
  })
    .notNull()
    .unique(),
  vigente: boolean('vigente').default(true).notNull(),
  observaciones_finales: text('observaciones_finales'),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

// =============================================================================
// MÓDULO 4: POSTULACIÓN, EVALUACIÓN Y CONTRATO DE ADOPCIÓN RESPONSABLE
// =============================================================================

export const postulanteAdoptante = pgTable('postulante_adoptante', {
  id: uuid('id').defaultRandom().primaryKey(),
  usuario_id: uuid('usuario_id')
    .notNull()
    .unique()
    .references(() => usuario.id, { onDelete: 'restrict' }),
  ci_documento: varchar('ci_documento', { length: 30 }).notNull().unique(),
  fecha_nacimiento: date('fecha_nacimiento', { mode: 'string' }).notNull(),
  ocupacion: varchar('ocupacion', { length: 120 }).notNull(),
  direccion_domicilio: varchar('direccion_domicilio', { length: 250 }).notNull(),
  zona_ciudad: varchar('zona_ciudad', { length: 120 }).notNull(),
  telefono_contacto: varchar('telefono_contacto', { length: 30 }),
  estado_postulante: estadoPostulanteEnum('estado_postulante')
    .default('Activo')
    .notNull(),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const solicitudAdopcion = pgTable(
  'solicitud_adopcion',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    codigo_solicitud: varchar('codigo_solicitud', { length: 30 })
      .notNull()
      .unique(),
    animal_id: uuid('animal_id')
      .notNull()
      .references(() => animalRescatado.id, { onDelete: 'restrict' }),
    postulante_id: uuid('postulante_id')
      .notNull()
      .references(() => postulanteAdoptante.id, { onDelete: 'restrict' }),
    evaluador_usuario_id: uuid('evaluador_usuario_id').references(
      () => usuario.id,
      { onDelete: 'restrict' },
    ),
    fecha_postulacion: timestamp('fecha_postulacion', {
      precision: 3,
      mode: 'date',
    })
      .defaultNow()
      .notNull(),
    puntaje_idoneidad: integer('puntaje_idoneidad'),
    estado_solicitud: estadoSolicitudAdopcionEnum('estado_solicitud')
      .default('Recibida')
      .notNull(),
    motivo_rechazo: text('motivo_rechazo'),
    version: integer('version').default(1).notNull(),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_solicitud_adopcion_animal_estado').on(
      t.animal_id,
      t.estado_solicitud,
    ),
  ],
);

export const cuestionarioEvaluacion = pgTable('cuestionario_evaluacion', {
  id: uuid('id').defaultRandom().primaryKey(),
  solicitud_id: uuid('solicitud_id')
    .notNull()
    .unique()
    .references(() => solicitudAdopcion.id, { onDelete: 'restrict' }),
  tipo_vivienda: tipoViviendaEnum('tipo_vivienda').notNull(),
  es_vivienda_propia: boolean('es_vivienda_propia').notNull(),
  autorizacion_arrendador: boolean('autorizacion_arrendador')
    .default(false)
    .notNull(),
  tiene_cerramiento: boolean('tiene_cerramiento').notNull(),
  hay_ninos_menores: boolean('hay_ninos_menores').notNull(),
  otras_mascotas_detalle: text('otras_mascotas_detalle'),
  horas_solo_al_dia: integer('horas_solo_al_dia').notNull(),
  presupuesto_mensual_estimado: numeric('presupuesto_mensual_estimado', {
    precision: 10,
    scale: 2,
  }).notNull(),
  puntaje_calculado: integer('puntaje_calculado'),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const visitaDomiciliariaPrevia = pgTable('visita_domiciliaria_previa', {
  id: uuid('id').defaultRandom().primaryKey(),
  solicitud_id: uuid('solicitud_id')
    .notNull()
    .unique()
    .references(() => solicitudAdopcion.id, { onDelete: 'restrict' }),
  evaluador_usuario_id: uuid('evaluador_usuario_id')
    .notNull()
    .references(() => usuario.id, { onDelete: 'restrict' }),
  fecha_programada: timestamp('fecha_programada', {
    precision: 3,
    mode: 'date',
  }).notNull(),
  fecha_realizada: timestamp('fecha_realizada', {
    precision: 3,
    mode: 'date',
  }),
  resultado_visita: resultadoVisitaDomiciliariaEnum('resultado_visita'),
  hallazgos_entorno: text('hallazgos_entorno'),
  evidencia_fotografica_url: varchar('evidencia_fotografica_url', {
    length: 500,
  }),
  creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .notNull(),
  actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const contratoAdopcionResponsable = pgTable(
  'contrato_adopcion_responsable',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    solicitud_id: uuid('solicitud_id')
      .notNull()
      .unique()
      .references(() => solicitudAdopcion.id, { onDelete: 'restrict' }),
    numero_contrato: varchar('numero_contrato', { length: 40 })
      .notNull()
      .unique(),
    hash_verificacion_qr: varchar('hash_verificacion_qr', { length: 128 })
      .notNull()
      .unique(),
    fecha_firma: timestamp('fecha_firma', {
      precision: 3,
      mode: 'date',
    }).notNull(),
    fecha_entrega_animal: date('fecha_entrega_animal', {
      mode: 'string',
    }).notNull(),
    clausulas_especiales: text('clausulas_especiales'),
    documento_pdf_url: varchar('documento_pdf_url', { length: 500 }),
    estado_contrato: estadoContratoAdopcionEnum('estado_contrato')
      .default('Vigente')
      .notNull(),
    eliminado_en: timestamp('eliminado_en', { precision: 3, mode: 'date' }),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
);

// =============================================================================
// MÓDULO 5: SEGUIMIENTO POST-ADOPCIÓN, ALERTAS Y REVOCATORIA
// =============================================================================

export const calendarioSeguimiento = pgTable(
  'calendario_seguimiento',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    contrato_id: uuid('contrato_id')
      .notNull()
      .references(() => contratoAdopcionResponsable.id, {
        onDelete: 'restrict',
      }),
    numero_hito: integer('numero_hito').notNull(),
    tipo_verificacion:
      tipoVerificacionSeguimientoEnum('tipo_verificacion').notNull(),
    fecha_programada: date('fecha_programada', { mode: 'string' }).notNull(),
    fecha_limite_tolerancia: date('fecha_limite_tolerancia', {
      mode: 'string',
    }).notNull(),
    estado_hito: estadoHitoSeguimientoEnum('estado_hito')
      .default('Pendiente')
      .notNull(),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    unique('uq_calendario_contrato_hito').on(t.contrato_id, t.numero_hito),
    index('idx_calendario_seguimiento_estado_limite').on(
      t.estado_hito,
      t.fecha_limite_tolerancia,
    ),
  ],
);

export const reporteVisitaPostAdopcion = pgTable(
  'reporte_visita_post_adopcion',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    calendario_seguimiento_id: uuid('calendario_seguimiento_id')
      .notNull()
      .unique()
      .references(() => calendarioSeguimiento.id, { onDelete: 'restrict' }),
    evaluador_usuario_id: uuid('evaluador_usuario_id')
      .notNull()
      .references(() => usuario.id, { onDelete: 'restrict' }),
    fecha_ejecucion: timestamp('fecha_ejecucion', {
      precision: 3,
      mode: 'date',
    }).notNull(),
    condicion_fisica:
      condicionFisicaPostAdopcionEnum('condicion_fisica').notNull(),
    estado_entorno: estadoEntornoPostAdopcionEnum('estado_entorno').notNull(),
    carnet_vacunas_al_dia: boolean('carnet_vacunas_al_dia').notNull(),
    calificacion_general: calificacionGeneralVisitaEnum(
      'calificacion_general',
    ).notNull(),
    observaciones: text('observaciones').notNull(),
    evidencia_url: varchar('evidencia_url', { length: 500 }),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
);

export const alertaRiesgoBienestar = pgTable(
  'alerta_riesgo_bienestar',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    contrato_id: uuid('contrato_id')
      .notNull()
      .references(() => contratoAdopcionResponsable.id, {
        onDelete: 'restrict',
      }),
    reporte_visita_id: uuid('reporte_visita_id').references(
      () => reporteVisitaPostAdopcion.id,
      { onDelete: 'restrict' },
    ),
    fecha_generacion: timestamp('fecha_generacion', {
      precision: 3,
      mode: 'date',
    })
      .defaultNow()
      .notNull(),
    origen_alerta: origenAlertaBienestarEnum('origen_alerta').notNull(),
    severidad: severidadAlertaEnum('severidad').notNull(),
    descripcion_riesgo: text('descripcion_riesgo').notNull(),
    estado_alerta: estadoAlertaBienestarEnum('estado_alerta')
      .default('Abierta')
      .notNull(),
    resolucion_tomada: text('resolucion_tomada'),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('idx_alerta_riesgo_estado_severidad').on(
      t.estado_alerta,
      t.severidad,
    ),
  ],
);

export const expedienteRevocatoriaRescate = pgTable(
  'expediente_revocatoria_rescate',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    contrato_id: uuid('contrato_id')
      .notNull()
      .references(() => contratoAdopcionResponsable.id, {
        onDelete: 'restrict',
      }),
    alerta_origen_id: uuid('alerta_origen_id')
      .notNull()
      .references(() => alertaRiesgoBienestar.id, { onDelete: 'restrict' }),
    codigo_expediente: varchar('codigo_expediente', { length: 40 })
      .notNull()
      .unique(),
    fecha_apertura: timestamp('fecha_apertura', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    causal_revocatoria: causalRevocatoriaEnum('causal_revocatoria').notNull(),
    fecha_ejecucion_recuperacion: timestamp('fecha_ejecucion_recuperacion', {
      precision: 3,
      mode: 'date',
    }),
    estado_expediente: estadoExpedienteRevocatoriaEnum('estado_expediente')
      .default('Abierto')
      .notNull(),
    acta_recuperacion_url: varchar('acta_recuperacion_url', { length: 500 }),
    creado_en: timestamp('creado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .notNull(),
    actualizado_en: timestamp('actualizado_en', { precision: 3, mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
);
