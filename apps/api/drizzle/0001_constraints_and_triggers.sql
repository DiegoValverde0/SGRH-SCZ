-- =============================================================================
-- SGRH-SCZ: Restricciones CHECK, Índices Únicos Parciales y Triggers PL/pgSQL
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. RESTRICCIONES CHECK DE INTEGRIDAD DE DOMINIO
-- -----------------------------------------------------------------------------
--> statement-breakpoint
ALTER TABLE animal_rescatado
  ADD CONSTRAINT chk_animal_edad_no_negativa
  CHECK (edad_estimada_meses >= 0);
--> statement-breakpoint
ALTER TABLE animal_rescatado
  ADD CONSTRAINT chk_animal_version_positiva
  CHECK (version >= 1);
--> statement-breakpoint
ALTER TABLE animal_rescatado
  ADD CONSTRAINT chk_animal_codigo_formato
  CHECK (codigo_unico_animal ~ '^SCZ-[0-9]{4}-[0-9]{4,}$');
--> statement-breakpoint
ALTER TABLE ficha_identificacion
  ADD CONSTRAINT chk_ficha_peso_positivo
  CHECK (peso_ingreso_kg IS NULL OR peso_ingreso_kg > 0);
--> statement-breakpoint
ALTER TABLE evaluacion_conductual
  ADD CONSTRAINT chk_evaluacion_nivel_energia
  CHECK (nivel_energia BETWEEN 1 AND 5);
--> statement-breakpoint
ALTER TABLE capacidad_hogar
  ADD CONSTRAINT chk_capacidad_maxima_positiva
  CHECK (capacidad_maxima_total >= 1);
--> statement-breakpoint
ALTER TABLE capacidad_hogar
  ADD CONSTRAINT chk_capacidad_ocupados_rango
  CHECK (cupos_ocupados_actuales >= 0 AND cupos_ocupados_actuales <= capacidad_maxima_total);
--> statement-breakpoint
ALTER TABLE capacidad_hogar
  ADD CONSTRAINT chk_capacidad_version_positiva
  CHECK (version >= 1);
--> statement-breakpoint
ALTER TABLE asignacion_hogar_temporal
  ADD CONSTRAINT chk_asignacion_fechas_estimadas
  CHECK (fecha_fin_estimada IS NULL OR fecha_fin_estimada >= fecha_inicio);
--> statement-breakpoint
ALTER TABLE asignacion_hogar_temporal
  ADD CONSTRAINT chk_asignacion_fechas_reales
  CHECK (fecha_fin_real IS NULL OR fecha_fin_real >= fecha_inicio);
--> statement-breakpoint
ALTER TABLE asignacion_hogar_temporal
  ADD CONSTRAINT chk_asignacion_version_positiva
  CHECK (version >= 1);
--> statement-breakpoint
ALTER TABLE solicitud_relevo_hogar
  ADD CONSTRAINT chk_relevo_fecha_limite
  CHECK (fecha_limite_relevo >= fecha_solicitud);
--> statement-breakpoint
ALTER TABLE protocolo_sanitario_especie
  ADD CONSTRAINT chk_protocolo_edad_orden
  CHECK (edad_minima_meses >= 0 AND orden_secuencia >= 1);
--> statement-breakpoint
ALTER TABLE registro_esterilizacion
  ADD CONSTRAINT chk_esterilizacion_consistencia
  CHECK (
    (estado_procedimiento = 'Realizada' AND fecha_cirugia IS NOT NULL)
    OR (
      estado_procedimiento IN ('ExentoPorEdad', 'ExentoPorSalud')
      AND fecha_compromiso_diferido IS NOT NULL
      AND motivo_exencion_temporal IS NOT NULL
      AND length(trim(motivo_exencion_temporal)) > 0
    )
  );
--> statement-breakpoint
ALTER TABLE postulante_adoptante
  ADD CONSTRAINT chk_postulante_edad_minima_21
  CHECK (fecha_nacimiento + INTERVAL '21 years' <= CURRENT_DATE);
--> statement-breakpoint
ALTER TABLE solicitud_adopcion
  ADD CONSTRAINT chk_solicitud_puntaje_rango
  CHECK (puntaje_idoneidad IS NULL OR (puntaje_idoneidad >= 0 AND puntaje_idoneidad <= 100));
--> statement-breakpoint
ALTER TABLE solicitud_adopcion
  ADD CONSTRAINT chk_solicitud_version_positiva
  CHECK (version >= 1);
--> statement-breakpoint
ALTER TABLE cuestionario_evaluacion
  ADD CONSTRAINT chk_cuestionario_horas_solo
  CHECK (horas_solo_al_dia BETWEEN 0 AND 24);
--> statement-breakpoint
ALTER TABLE cuestionario_evaluacion
  ADD CONSTRAINT chk_cuestionario_presupuesto_no_negativo
  CHECK (presupuesto_mensual_estimado >= 0);
--> statement-breakpoint
ALTER TABLE cuestionario_evaluacion
  ADD CONSTRAINT chk_cuestionario_puntaje_rango
  CHECK (puntaje_calculado IS NULL OR (puntaje_calculado >= 0 AND puntaje_calculado <= 100));
--> statement-breakpoint
ALTER TABLE calendario_seguimiento
  ADD CONSTRAINT chk_calendario_numero_hito
  CHECK (numero_hito IN (1, 2, 3));
--> statement-breakpoint
ALTER TABLE calendario_seguimiento
  ADD CONSTRAINT chk_calendario_fecha_tolerancia
  CHECK (fecha_limite_tolerancia >= fecha_programada);

-- -----------------------------------------------------------------------------
-- 2. ÍNDICES ÚNICOS PARCIALES (REGLAS DE CONCURRENCIA Y EXCLUSIVIDAD)
-- -----------------------------------------------------------------------------
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_asignacion_activa_por_animal
  ON asignacion_hogar_temporal (animal_id)
  WHERE estado_asignacion = 'Activa';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_solicitud_activa_animal_postulante
  ON solicitud_adopcion (animal_id, postulante_id)
  WHERE estado_solicitud IN (
    'Recibida',
    'EnEvaluacionCuestionario',
    'VisitaProgramada',
    'Aprobada',
    'ContratoFirmado'
  );
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_solicitud_adjudicada_por_animal
  ON solicitud_adopcion (animal_id)
  WHERE estado_solicitud IN ('Aprobada', 'ContratoFirmado');

-- -----------------------------------------------------------------------------
-- 3. TRIGGERS DE INMUTABILIDAD Y PROTECCIÓN CONTRA BORRADO FÍSICO (RNF-04)
-- -----------------------------------------------------------------------------
--> statement-breakpoint
CREATE OR REPLACE FUNCTION fn_bloquear_modificacion_historial()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'HistorialEstadoAnimal es append-only: prohibido % (RF-03 / RNF-04)', TG_OP
    USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_historial_estado_append_only ON historial_estado_animal;
--> statement-breakpoint
CREATE TRIGGER trg_historial_estado_append_only
BEFORE UPDATE OR DELETE ON historial_estado_animal
FOR EACH ROW
EXECUTE FUNCTION fn_bloquear_modificacion_historial();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION fn_bloquear_borrado_fisico_rnf04()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Prohibido DELETE físico en % según RNF-04; utilice eliminado_en o transición de estado', TG_TABLE_NAME
    USING ERRCODE = '23001';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_animal_rescatado_no_delete ON animal_rescatado;
--> statement-breakpoint
CREATE TRIGGER trg_animal_rescatado_no_delete
BEFORE DELETE ON animal_rescatado
FOR EACH ROW
EXECUTE FUNCTION fn_bloquear_borrado_fisico_rnf04();
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_aplicacion_vacuna_no_delete ON aplicacion_vacuna_tratamiento;
--> statement-breakpoint
CREATE TRIGGER trg_aplicacion_vacuna_no_delete
BEFORE DELETE ON aplicacion_vacuna_tratamiento
FOR EACH ROW
EXECUTE FUNCTION fn_bloquear_borrado_fisico_rnf04();
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_contrato_adopcion_no_delete ON contrato_adopcion_responsable;
--> statement-breakpoint
CREATE TRIGGER trg_contrato_adopcion_no_delete
BEFORE DELETE ON contrato_adopcion_responsable
FOR EACH ROW
EXECUTE FUNCTION fn_bloquear_borrado_fisico_rnf04();
