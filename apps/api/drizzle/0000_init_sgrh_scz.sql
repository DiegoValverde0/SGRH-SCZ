CREATE TYPE "public"."calificacion_general_visita" AS ENUM('Optimo', 'Aceptable', 'Deficiente', 'Critico');--> statement-breakpoint
CREATE TYPE "public"."causal_revocatoria" AS ENUM('Maltrato', 'Abandono', 'IncumplimientoSeguimiento', 'IncumplimientoEsterilizacion', 'EntregaATerceros', 'CondicionesInadecuadas');--> statement-breakpoint
CREATE TYPE "public"."condicion_fisica_post_adopcion" AS ENUM('Optima', 'Buena', 'Regular', 'Deficiente', 'Critica');--> statement-breakpoint
CREATE TYPE "public"."especie_animal" AS ENUM('Perro', 'Gato');--> statement-breakpoint
CREATE TYPE "public"."estado_alerta_bienestar" AS ENUM('Abierta', 'EnInvestigacion', 'Resuelta', 'EscaladaRevocatoria');--> statement-breakpoint
CREATE TYPE "public"."estado_animal" AS ENUM('Reportado', 'EnCuarentena', 'EnTratamiento', 'ListoParaAdopcion', 'EnProcesoAdopcion', 'Adoptado', 'CerradoExitoso');--> statement-breakpoint
CREATE TYPE "public"."estado_animo_animal" AS ENUM('Optimo', 'Tranquilo', 'Ansioso', 'Decaido', 'Agresivo');--> statement-breakpoint
CREATE TYPE "public"."estado_asignacion_hogar" AS ENUM('Activa', 'Finalizada', 'Relevada', 'Cancelada');--> statement-breakpoint
CREATE TYPE "public"."estado_contrato_adopcion" AS ENUM('Vigente', 'FinalizadoExitoso', 'Revocado');--> statement-breakpoint
CREATE TYPE "public"."estado_entorno_post_adopcion" AS ENUM('Adecuado', 'ConObservaciones', 'Inadecuado', 'Riesgoso');--> statement-breakpoint
CREATE TYPE "public"."estado_expediente_revocatoria" AS ENUM('Abierto', 'EnEjecucion', 'Ejecutada', 'CerradoSinEfecto');--> statement-breakpoint
CREATE TYPE "public"."estado_habilitacion_hogar" AS ENUM('Activo', 'Pausado', 'Suspendido');--> statement-breakpoint
CREATE TYPE "public"."estado_hito_seguimiento" AS ENUM('Pendiente', 'Cumplido', 'Atrasado', 'Incumplido', 'Cancelado');--> statement-breakpoint
CREATE TYPE "public"."estado_postulante" AS ENUM('Activo', 'Observado', 'Suspendido');--> statement-breakpoint
CREATE TYPE "public"."estado_procedimiento_esterilizacion" AS ENUM('Realizada', 'ExentoPorEdad', 'ExentoPorSalud');--> statement-breakpoint
CREATE TYPE "public"."estado_reporte_rescate" AS ENUM('Pendiente', 'EnAtencion', 'Rescatado', 'CerradoSinHallazgo', 'Cancelado');--> statement-breakpoint
CREATE TYPE "public"."estado_solicitud_adopcion" AS ENUM('Recibida', 'EnEvaluacionCuestionario', 'VisitaProgramada', 'Aprobada', 'ContratoFirmado', 'Rechazada', 'CanceladaPorAdopcion', 'Retirada');--> statement-breakpoint
CREATE TYPE "public"."estado_solicitud_relevo" AS ENUM('Pendiente', 'EnBusqueda', 'Reasignado', 'Cancelado');--> statement-breakpoint
CREATE TYPE "public"."motivo_relevo_hogar" AS ENUM('Viaje', 'EmergenciaPersonal', 'IncompatibilidadConductual', 'FinPlazoAcordado', 'CambioSaludAnimal', 'Otro');--> statement-breakpoint
CREATE TYPE "public"."nivel_apetito" AS ENUM('Normal', 'Aumentado', 'Disminuido', 'Nulo');--> statement-breakpoint
CREATE TYPE "public"."origen_alerta_bienestar" AS ENUM('AtrasoHito', 'CalificacionDeficiente', 'DenunciaExterna', 'IncumplimientoEsterilizacion');--> statement-breakpoint
CREATE TYPE "public"."resultado_visita_domiciliaria" AS ENUM('Aprobada', 'Condicionada', 'Rechazada');--> statement-breakpoint
CREATE TYPE "public"."rol_usuario" AS ENUM('AdministradorRefugio', 'CoordinadorRescatesHogares', 'MedicoVeterinarioAliado', 'EvaluadorAdopciones', 'VoluntarioHogarTemporal', 'PostulanteAdoptante');--> statement-breakpoint
CREATE TYPE "public"."severidad_alerta" AS ENUM('Baja', 'Media', 'Alta', 'Critica');--> statement-breakpoint
CREATE TYPE "public"."sexo_animal" AS ENUM('Macho', 'Hembra', 'Desconocido');--> statement-breakpoint
CREATE TYPE "public"."tamano_animal" AS ENUM('Pequeno', 'Mediano', 'Grande');--> statement-breakpoint
CREATE TYPE "public"."tipo_requisito_sanitario" AS ENUM('Vacuna', 'Desparasitacion', 'ExamenClinico', 'Esterilizacion');--> statement-breakpoint
CREATE TYPE "public"."tipo_verificacion_seguimiento" AS ENUM('VisitaPresencial', 'Videollamada', 'ReporteFotografico');--> statement-breakpoint
CREATE TYPE "public"."tipo_vivienda" AS ENUM('Casa', 'Departamento', 'Quinta', 'Otro');--> statement-breakpoint
CREATE TYPE "public"."urgencia_rescate" AS ENUM('Baja', 'Media', 'Alta', 'Critica');--> statement-breakpoint
CREATE TABLE "alerta_riesgo_bienestar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contrato_id" uuid NOT NULL,
	"reporte_visita_id" uuid,
	"fecha_generacion" timestamp (3) DEFAULT now() NOT NULL,
	"origen_alerta" "origen_alerta_bienestar" NOT NULL,
	"severidad" "severidad_alerta" NOT NULL,
	"descripcion_riesgo" text NOT NULL,
	"estado_alerta" "estado_alerta_bienestar" DEFAULT 'Abierta' NOT NULL,
	"resolucion_tomada" text,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alta_medica_adopcion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"animal_id" uuid NOT NULL,
	"veterinario_usuario_id" uuid NOT NULL,
	"fecha_emision" timestamp (3) DEFAULT now() NOT NULL,
	"codigo_certificado_sanitario" varchar(40) NOT NULL,
	"vigente" boolean DEFAULT true NOT NULL,
	"observaciones_finales" text,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "alta_medica_adopcion_animal_id_unique" UNIQUE("animal_id"),
	CONSTRAINT "alta_medica_adopcion_codigo_certificado_sanitario_unique" UNIQUE("codigo_certificado_sanitario")
);
--> statement-breakpoint
CREATE TABLE "animal_rescatado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo_unico_animal" varchar(20) NOT NULL,
	"nombre_temporal" varchar(100) NOT NULL,
	"especie" "especie_animal" NOT NULL,
	"raza_mestizaje" varchar(100) NOT NULL,
	"sexo" "sexo_animal" NOT NULL,
	"edad_estimada_meses" integer NOT NULL,
	"tamano" "tamano_animal" NOT NULL,
	"estado_actual" "estado_animal" DEFAULT 'Reportado' NOT NULL,
	"fecha_ingreso" timestamp (3) DEFAULT now() NOT NULL,
	"reporte_rescate_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"eliminado_en" timestamp (3),
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "animal_rescatado_codigo_unico_animal_unique" UNIQUE("codigo_unico_animal")
);
--> statement-breakpoint
CREATE TABLE "aplicacion_vacuna_tratamiento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"animal_id" uuid NOT NULL,
	"protocolo_id" uuid NOT NULL,
	"veterinaria_id" uuid NOT NULL,
	"veterinario_usuario_id" uuid NOT NULL,
	"fecha_aplicacion" timestamp (3) NOT NULL,
	"fecha_proxima_dosis" timestamp (3),
	"lote_producto" varchar(80),
	"observaciones" text,
	"eliminado_en" timestamp (3),
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "asignacion_hogar_temporal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"animal_id" uuid NOT NULL,
	"voluntario_hogar_id" uuid NOT NULL,
	"fecha_inicio" timestamp (3) DEFAULT now() NOT NULL,
	"fecha_fin_estimada" timestamp (3),
	"fecha_fin_real" timestamp (3),
	"estado_asignacion" "estado_asignacion_hogar" DEFAULT 'Activa' NOT NULL,
	"notas_entrega" text,
	"version" integer DEFAULT 1 NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bitacora_cuidado_hogar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asignacion_id" uuid NOT NULL,
	"fecha_registro" timestamp (3) DEFAULT now() NOT NULL,
	"estado_animo" "estado_animo_animal" NOT NULL,
	"apetito" "nivel_apetito" NOT NULL,
	"observacion_diaria" text NOT NULL,
	"evidencia_foto_url" varchar(500),
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendario_seguimiento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contrato_id" uuid NOT NULL,
	"numero_hito" integer NOT NULL,
	"tipo_verificacion" "tipo_verificacion_seguimiento" NOT NULL,
	"fecha_programada" date NOT NULL,
	"fecha_limite_tolerancia" date NOT NULL,
	"estado_hito" "estado_hito_seguimiento" DEFAULT 'Pendiente' NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "uq_calendario_contrato_hito" UNIQUE("contrato_id","numero_hito")
);
--> statement-breakpoint
CREATE TABLE "capacidad_hogar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"voluntario_hogar_id" uuid NOT NULL,
	"capacidad_maxima_total" integer NOT NULL,
	"cupos_ocupados_actuales" integer DEFAULT 0 NOT NULL,
	"acepta_perros" boolean DEFAULT true NOT NULL,
	"acepta_gatos" boolean DEFAULT false NOT NULL,
	"acepta_cuarentena" boolean DEFAULT false NOT NULL,
	"acepta_cachorros" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "capacidad_hogar_voluntario_hogar_id_unique" UNIQUE("voluntario_hogar_id")
);
--> statement-breakpoint
CREATE TABLE "contrato_adopcion_responsable" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"solicitud_id" uuid NOT NULL,
	"numero_contrato" varchar(40) NOT NULL,
	"hash_verificacion_qr" varchar(128) NOT NULL,
	"fecha_firma" timestamp (3) NOT NULL,
	"fecha_entrega_animal" date NOT NULL,
	"clausulas_especiales" text,
	"documento_pdf_url" varchar(500),
	"estado_contrato" "estado_contrato_adopcion" DEFAULT 'Vigente' NOT NULL,
	"eliminado_en" timestamp (3),
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "contrato_adopcion_responsable_solicitud_id_unique" UNIQUE("solicitud_id"),
	CONSTRAINT "contrato_adopcion_responsable_numero_contrato_unique" UNIQUE("numero_contrato"),
	CONSTRAINT "contrato_adopcion_responsable_hash_verificacion_qr_unique" UNIQUE("hash_verificacion_qr")
);
--> statement-breakpoint
CREATE TABLE "cuestionario_evaluacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"solicitud_id" uuid NOT NULL,
	"tipo_vivienda" "tipo_vivienda" NOT NULL,
	"es_vivienda_propia" boolean NOT NULL,
	"autorizacion_arrendador" boolean DEFAULT false NOT NULL,
	"tiene_cerramiento" boolean NOT NULL,
	"hay_ninos_menores" boolean NOT NULL,
	"otras_mascotas_detalle" text,
	"horas_solo_al_dia" integer NOT NULL,
	"presupuesto_mensual_estimado" numeric(10, 2) NOT NULL,
	"puntaje_calculado" integer,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "cuestionario_evaluacion_solicitud_id_unique" UNIQUE("solicitud_id")
);
--> statement-breakpoint
CREATE TABLE "evaluacion_conductual" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"animal_id" uuid NOT NULL,
	"fecha_evaluacion" timestamp (3) DEFAULT now() NOT NULL,
	"nivel_energia" integer NOT NULL,
	"apto_con_perros" boolean NOT NULL,
	"apto_con_gatos" boolean NOT NULL,
	"apto_con_ninos" boolean NOT NULL,
	"requiere_patio_cerrado" boolean NOT NULL,
	"observaciones_conducta" text,
	"evaluador_id" uuid NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expediente_revocatoria_rescate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contrato_id" uuid NOT NULL,
	"alerta_origen_id" uuid NOT NULL,
	"codigo_expediente" varchar(40) NOT NULL,
	"fecha_apertura" timestamp (3) DEFAULT now() NOT NULL,
	"causal_revocatoria" "causal_revocatoria" NOT NULL,
	"fecha_ejecucion_recuperacion" timestamp (3),
	"estado_expediente" "estado_expediente_revocatoria" DEFAULT 'Abierto' NOT NULL,
	"acta_recuperacion_url" varchar(500),
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "expediente_revocatoria_rescate_codigo_expediente_unique" UNIQUE("codigo_expediente")
);
--> statement-breakpoint
CREATE TABLE "ficha_identificacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"animal_id" uuid NOT NULL,
	"color_pelaje" varchar(100) NOT NULL,
	"senas_particulares" text NOT NULL,
	"peso_ingreso_kg" numeric(5, 2),
	"numero_microchip" varchar(64),
	"foto_principal_url" varchar(500) NOT NULL,
	"observaciones_fisicas" text,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "ficha_identificacion_animal_id_unique" UNIQUE("animal_id"),
	CONSTRAINT "ficha_identificacion_numero_microchip_unique" UNIQUE("numero_microchip")
);
--> statement-breakpoint
CREATE TABLE "historial_estado_animal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"animal_id" uuid NOT NULL,
	"estado_anterior" "estado_animal",
	"estado_nuevo" "estado_animal" NOT NULL,
	"fecha_cambio" timestamp (3) DEFAULT now() NOT NULL,
	"motivo_cambio" text NOT NULL,
	"usuario_responsable_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "postulante_adoptante" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"ci_documento" varchar(30) NOT NULL,
	"fecha_nacimiento" date NOT NULL,
	"ocupacion" varchar(120) NOT NULL,
	"direccion_domicilio" varchar(250) NOT NULL,
	"zona_ciudad" varchar(120) NOT NULL,
	"telefono_contacto" varchar(30),
	"estado_postulante" "estado_postulante" DEFAULT 'Activo' NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "postulante_adoptante_usuario_id_unique" UNIQUE("usuario_id"),
	CONSTRAINT "postulante_adoptante_ci_documento_unique" UNIQUE("ci_documento")
);
--> statement-breakpoint
CREATE TABLE "protocolo_sanitario_especie" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"especie" "especie_animal" NOT NULL,
	"nombre_requisito" varchar(120) NOT NULL,
	"tipo_requisito" "tipo_requisito_sanitario" NOT NULL,
	"edad_minima_meses" integer DEFAULT 0 NOT NULL,
	"es_obligatorio_adopcion" boolean DEFAULT true NOT NULL,
	"orden_secuencia" integer NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "uq_protocolo_especie_nombre" UNIQUE("especie","nombre_requisito")
);
--> statement-breakpoint
CREATE TABLE "registro_esterilizacion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"animal_id" uuid NOT NULL,
	"veterinaria_id" uuid NOT NULL,
	"veterinario_usuario_id" uuid NOT NULL,
	"fecha_cirugia" timestamp (3),
	"estado_procedimiento" "estado_procedimiento_esterilizacion" NOT NULL,
	"motivo_exencion_temporal" text,
	"fecha_compromiso_diferido" date,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "registro_esterilizacion_animal_id_unique" UNIQUE("animal_id")
);
--> statement-breakpoint
CREATE TABLE "reporte_rescate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo_reporte" varchar(30) NOT NULL,
	"fecha_hora_reporte" timestamp (3) DEFAULT now() NOT NULL,
	"zona_ubicacion" varchar(120) NOT NULL,
	"latitud" numeric(9, 6),
	"longitud" numeric(9, 6),
	"descripcion_situacion" text NOT NULL,
	"urgencia" "urgencia_rescate" NOT NULL,
	"estado_reporte" "estado_reporte_rescate" DEFAULT 'Pendiente' NOT NULL,
	"foto_inicial_url" varchar(500),
	"registrado_por_id" uuid NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "reporte_rescate_codigo_reporte_unique" UNIQUE("codigo_reporte")
);
--> statement-breakpoint
CREATE TABLE "reporte_visita_post_adopcion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendario_seguimiento_id" uuid NOT NULL,
	"evaluador_usuario_id" uuid NOT NULL,
	"fecha_ejecucion" timestamp (3) NOT NULL,
	"condicion_fisica" "condicion_fisica_post_adopcion" NOT NULL,
	"estado_entorno" "estado_entorno_post_adopcion" NOT NULL,
	"carnet_vacunas_al_dia" boolean NOT NULL,
	"calificacion_general" "calificacion_general_visita" NOT NULL,
	"observaciones" text NOT NULL,
	"evidencia_url" varchar(500),
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "reporte_visita_post_adopcion_calendario_seguimiento_id_unique" UNIQUE("calendario_seguimiento_id")
);
--> statement-breakpoint
CREATE TABLE "solicitud_adopcion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo_solicitud" varchar(30) NOT NULL,
	"animal_id" uuid NOT NULL,
	"postulante_id" uuid NOT NULL,
	"evaluador_usuario_id" uuid,
	"fecha_postulacion" timestamp (3) DEFAULT now() NOT NULL,
	"puntaje_idoneidad" integer,
	"estado_solicitud" "estado_solicitud_adopcion" DEFAULT 'Recibida' NOT NULL,
	"motivo_rechazo" text,
	"version" integer DEFAULT 1 NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "solicitud_adopcion_codigo_solicitud_unique" UNIQUE("codigo_solicitud")
);
--> statement-breakpoint
CREATE TABLE "solicitud_relevo_hogar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asignacion_actual_id" uuid NOT NULL,
	"fecha_solicitud" timestamp (3) DEFAULT now() NOT NULL,
	"fecha_limite_relevo" timestamp (3) NOT NULL,
	"motivo_relevo" "motivo_relevo_hogar" NOT NULL,
	"detalle_motivo" text NOT NULL,
	"estado_solicitud" "estado_solicitud_relevo" DEFAULT 'Pendiente' NOT NULL,
	"nueva_asignacion_id" uuid,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre_completo" varchar(150) NOT NULL,
	"email" varchar(180) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"rol" "rol_usuario" NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "veterinaria_aliada" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre_clinica" varchar(150) NOT NULL,
	"nit_registro" varchar(40) NOT NULL,
	"direccion" varchar(250) NOT NULL,
	"telefono_emergencia" varchar(30) NOT NULL,
	"convenio_activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "veterinaria_aliada_nit_registro_unique" UNIQUE("nit_registro")
);
--> statement-breakpoint
CREATE TABLE "visita_domiciliaria_previa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"solicitud_id" uuid NOT NULL,
	"evaluador_usuario_id" uuid NOT NULL,
	"fecha_programada" timestamp (3) NOT NULL,
	"fecha_realizada" timestamp (3),
	"resultado_visita" "resultado_visita_domiciliaria",
	"hallazgos_entorno" text,
	"evidencia_fotografica_url" varchar(500),
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "visita_domiciliaria_previa_solicitud_id_unique" UNIQUE("solicitud_id")
);
--> statement-breakpoint
CREATE TABLE "voluntario_hogar_paso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"ci_documento" varchar(30) NOT NULL,
	"telefono_contacto" varchar(30) NOT NULL,
	"zona_domicilio" varchar(120) NOT NULL,
	"tipo_vivienda" "tipo_vivienda" NOT NULL,
	"tiene_patio_cerrado" boolean NOT NULL,
	"estado_habilitacion" "estado_habilitacion_hogar" DEFAULT 'Activo' NOT NULL,
	"fecha_alta" timestamp (3) DEFAULT now() NOT NULL,
	"creado_en" timestamp (3) DEFAULT now() NOT NULL,
	"actualizado_en" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "voluntario_hogar_paso_usuario_id_unique" UNIQUE("usuario_id"),
	CONSTRAINT "voluntario_hogar_paso_ci_documento_unique" UNIQUE("ci_documento")
);
--> statement-breakpoint
ALTER TABLE "alerta_riesgo_bienestar" ADD CONSTRAINT "alerta_riesgo_bienestar_contrato_id_contrato_adopcion_responsable_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contrato_adopcion_responsable"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerta_riesgo_bienestar" ADD CONSTRAINT "alerta_riesgo_bienestar_reporte_visita_id_reporte_visita_post_adopcion_id_fk" FOREIGN KEY ("reporte_visita_id") REFERENCES "public"."reporte_visita_post_adopcion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alta_medica_adopcion" ADD CONSTRAINT "alta_medica_adopcion_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alta_medica_adopcion" ADD CONSTRAINT "alta_medica_adopcion_veterinario_usuario_id_usuario_id_fk" FOREIGN KEY ("veterinario_usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "animal_rescatado" ADD CONSTRAINT "animal_rescatado_reporte_rescate_id_reporte_rescate_id_fk" FOREIGN KEY ("reporte_rescate_id") REFERENCES "public"."reporte_rescate"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicacion_vacuna_tratamiento" ADD CONSTRAINT "aplicacion_vacuna_tratamiento_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicacion_vacuna_tratamiento" ADD CONSTRAINT "aplicacion_vacuna_tratamiento_protocolo_id_protocolo_sanitario_especie_id_fk" FOREIGN KEY ("protocolo_id") REFERENCES "public"."protocolo_sanitario_especie"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicacion_vacuna_tratamiento" ADD CONSTRAINT "aplicacion_vacuna_tratamiento_veterinaria_id_veterinaria_aliada_id_fk" FOREIGN KEY ("veterinaria_id") REFERENCES "public"."veterinaria_aliada"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aplicacion_vacuna_tratamiento" ADD CONSTRAINT "aplicacion_vacuna_tratamiento_veterinario_usuario_id_usuario_id_fk" FOREIGN KEY ("veterinario_usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asignacion_hogar_temporal" ADD CONSTRAINT "asignacion_hogar_temporal_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asignacion_hogar_temporal" ADD CONSTRAINT "asignacion_hogar_temporal_voluntario_hogar_id_voluntario_hogar_paso_id_fk" FOREIGN KEY ("voluntario_hogar_id") REFERENCES "public"."voluntario_hogar_paso"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bitacora_cuidado_hogar" ADD CONSTRAINT "bitacora_cuidado_hogar_asignacion_id_asignacion_hogar_temporal_id_fk" FOREIGN KEY ("asignacion_id") REFERENCES "public"."asignacion_hogar_temporal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendario_seguimiento" ADD CONSTRAINT "calendario_seguimiento_contrato_id_contrato_adopcion_responsable_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contrato_adopcion_responsable"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capacidad_hogar" ADD CONSTRAINT "capacidad_hogar_voluntario_hogar_id_voluntario_hogar_paso_id_fk" FOREIGN KEY ("voluntario_hogar_id") REFERENCES "public"."voluntario_hogar_paso"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_adopcion_responsable" ADD CONSTRAINT "contrato_adopcion_responsable_solicitud_id_solicitud_adopcion_id_fk" FOREIGN KEY ("solicitud_id") REFERENCES "public"."solicitud_adopcion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuestionario_evaluacion" ADD CONSTRAINT "cuestionario_evaluacion_solicitud_id_solicitud_adopcion_id_fk" FOREIGN KEY ("solicitud_id") REFERENCES "public"."solicitud_adopcion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluacion_conductual" ADD CONSTRAINT "evaluacion_conductual_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluacion_conductual" ADD CONSTRAINT "evaluacion_conductual_evaluador_id_usuario_id_fk" FOREIGN KEY ("evaluador_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expediente_revocatoria_rescate" ADD CONSTRAINT "expediente_revocatoria_rescate_contrato_id_contrato_adopcion_responsable_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contrato_adopcion_responsable"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expediente_revocatoria_rescate" ADD CONSTRAINT "expediente_revocatoria_rescate_alerta_origen_id_alerta_riesgo_bienestar_id_fk" FOREIGN KEY ("alerta_origen_id") REFERENCES "public"."alerta_riesgo_bienestar"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ficha_identificacion" ADD CONSTRAINT "ficha_identificacion_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historial_estado_animal" ADD CONSTRAINT "historial_estado_animal_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historial_estado_animal" ADD CONSTRAINT "historial_estado_animal_usuario_responsable_id_usuario_id_fk" FOREIGN KEY ("usuario_responsable_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "postulante_adoptante" ADD CONSTRAINT "postulante_adoptante_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_esterilizacion" ADD CONSTRAINT "registro_esterilizacion_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_esterilizacion" ADD CONSTRAINT "registro_esterilizacion_veterinaria_id_veterinaria_aliada_id_fk" FOREIGN KEY ("veterinaria_id") REFERENCES "public"."veterinaria_aliada"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_esterilizacion" ADD CONSTRAINT "registro_esterilizacion_veterinario_usuario_id_usuario_id_fk" FOREIGN KEY ("veterinario_usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reporte_rescate" ADD CONSTRAINT "reporte_rescate_registrado_por_id_usuario_id_fk" FOREIGN KEY ("registrado_por_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reporte_visita_post_adopcion" ADD CONSTRAINT "reporte_visita_post_adopcion_calendario_seguimiento_id_calendario_seguimiento_id_fk" FOREIGN KEY ("calendario_seguimiento_id") REFERENCES "public"."calendario_seguimiento"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reporte_visita_post_adopcion" ADD CONSTRAINT "reporte_visita_post_adopcion_evaluador_usuario_id_usuario_id_fk" FOREIGN KEY ("evaluador_usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitud_adopcion" ADD CONSTRAINT "solicitud_adopcion_animal_id_animal_rescatado_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animal_rescatado"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitud_adopcion" ADD CONSTRAINT "solicitud_adopcion_postulante_id_postulante_adoptante_id_fk" FOREIGN KEY ("postulante_id") REFERENCES "public"."postulante_adoptante"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitud_adopcion" ADD CONSTRAINT "solicitud_adopcion_evaluador_usuario_id_usuario_id_fk" FOREIGN KEY ("evaluador_usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitud_relevo_hogar" ADD CONSTRAINT "solicitud_relevo_hogar_asignacion_actual_id_asignacion_hogar_temporal_id_fk" FOREIGN KEY ("asignacion_actual_id") REFERENCES "public"."asignacion_hogar_temporal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitud_relevo_hogar" ADD CONSTRAINT "solicitud_relevo_hogar_nueva_asignacion_id_asignacion_hogar_temporal_id_fk" FOREIGN KEY ("nueva_asignacion_id") REFERENCES "public"."asignacion_hogar_temporal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visita_domiciliaria_previa" ADD CONSTRAINT "visita_domiciliaria_previa_solicitud_id_solicitud_adopcion_id_fk" FOREIGN KEY ("solicitud_id") REFERENCES "public"."solicitud_adopcion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visita_domiciliaria_previa" ADD CONSTRAINT "visita_domiciliaria_previa_evaluador_usuario_id_usuario_id_fk" FOREIGN KEY ("evaluador_usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voluntario_hogar_paso" ADD CONSTRAINT "voluntario_hogar_paso_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_alerta_riesgo_estado_severidad" ON "alerta_riesgo_bienestar" USING btree ("estado_alerta","severidad");--> statement-breakpoint
CREATE INDEX "idx_animal_rescatado_estado_actual" ON "animal_rescatado" USING btree ("estado_actual");--> statement-breakpoint
CREATE INDEX "idx_animal_rescatado_especie_estado" ON "animal_rescatado" USING btree ("especie","estado_actual");--> statement-breakpoint
CREATE INDEX "idx_aplicacion_sanitaria_animal_protocolo" ON "aplicacion_vacuna_tratamiento" USING btree ("animal_id","protocolo_id");--> statement-breakpoint
CREATE INDEX "idx_asignacion_hogar_voluntario_estado" ON "asignacion_hogar_temporal" USING btree ("voluntario_hogar_id","estado_asignacion");--> statement-breakpoint
CREATE INDEX "idx_bitacora_cuidado_asignacion_fecha" ON "bitacora_cuidado_hogar" USING btree ("asignacion_id","fecha_registro");--> statement-breakpoint
CREATE INDEX "idx_calendario_seguimiento_estado_limite" ON "calendario_seguimiento" USING btree ("estado_hito","fecha_limite_tolerancia");--> statement-breakpoint
CREATE INDEX "idx_capacidad_hogar_filtros" ON "capacidad_hogar" USING btree ("acepta_perros","acepta_gatos","acepta_cuarentena");--> statement-breakpoint
CREATE INDEX "idx_evaluacion_conductual_animal_fecha" ON "evaluacion_conductual" USING btree ("animal_id","fecha_evaluacion");--> statement-breakpoint
CREATE INDEX "idx_historial_estado_animal_fecha" ON "historial_estado_animal" USING btree ("animal_id","fecha_cambio");--> statement-breakpoint
CREATE INDEX "idx_solicitud_adopcion_animal_estado" ON "solicitud_adopcion" USING btree ("animal_id","estado_solicitud");--> statement-breakpoint
CREATE INDEX "idx_voluntario_hogar_estado" ON "voluntario_hogar_paso" USING btree ("estado_habilitacion");