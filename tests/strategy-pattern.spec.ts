import { describe, expect, it } from '@jest/globals';
import {
  AccionSistema,
  CalificacionGeneralVisita,
  DomainValidationError,
  EspecieAnimal,
  EstadoAnimal,
  EstadoHabilitacionHogar,
  EstadoProcedimientoEsterilizacion,
  EstadoSolicitudAdopcion,
  ForbiddenRoleError,
  InvalidStateTransitionError,
  OrigenAlertaBienestar,
  RolUsuario,
  SeveridadAlerta,
  StrategyRegistry,
  TipoRequisitoSanitario,
  TipoVivienda,
  UrgenciaRescate,
  createDefaultAlertaBienestarContext,
  createDefaultAnimalTransitionContext,
  createDefaultCalendarioHitosContext,
  createDefaultElegibilidadHogarContext,
  createDefaultEsterilizacionPolicyContext,
  createDefaultPerfilEvaluacionContext,
  createDefaultPrioridadRescateContext,
  createDefaultProtocoloEspecieContext,
  createDefaultRankingHogarContext,
  createDefaultRbacContext,
  evaluarCompatibilidadAdopcion,
  proyectarContratoPublicoQr,
} from '@sgrh/domain';

describe('Patrón Strategy — Cobertura transversal en los 5 módulos y RBAC', () => {
  it('StrategyRegistry resuelve en O(1), lista claves y rechaza claves desconocidas (OCP)', () => {
    const registry = new StrategyRegistry<
      string,
      { readonly key: string; apply: (v: number) => number }
    >([{ key: 'Estandar', apply: (v: number) => v }]);

    expect(registry.has('Estandar')).toBe(true);
    expect(registry.resolve('Estandar').apply(10)).toBe(10);

    registry.register({ key: 'Doble', apply: (v: number) => v * 2 });
    expect(registry.listKeys()).toEqual(['Estandar', 'Doble']);
    expect(registry.resolve('Doble').apply(10)).toBe(20);

    expect(() => registry.resolve('Inexistente' as 'Estandar')).toThrow(
      DomainValidationError,
    );
  });

  it('RBAC Strategy: permite las 3 acciones de autoservicio de PostulanteAdoptante sin abrir datos personales ni alta médica', () => {
    const rbac = createDefaultRbacContext();

    expect(
      rbac.isAllowed(
        RolUsuario.PostulanteAdoptante,
        AccionSistema.CREAR_SOLICITUD_ADOPCION,
      ),
    ).toBe(true);
    expect(
      rbac.isAllowed(
        RolUsuario.PostulanteAdoptante,
        AccionSistema.ENVIAR_CUESTIONARIO_PROPIO,
      ),
    ).toBe(true);
    expect(
      rbac.isAllowed(
        RolUsuario.PostulanteAdoptante,
        AccionSistema.CARGAR_EVIDENCIA_SEGUIMIENTO,
      ),
    ).toBe(true);

    expect(() =>
      rbac.assertAllowed(
        RolUsuario.PostulanteAdoptante,
        AccionSistema.EMITIR_ALTA_MEDICA,
      ),
    ).toThrow(ForbiddenRoleError);
    expect(
      rbac.isAllowed(
        RolUsuario.PostulanteAdoptante,
        AccionSistema.VER_DATOS_PERSONALES,
      ),
    ).toBe(false);
  });

  it('Módulo 1 (PrioridadRescateContext): prioriza SLA y cuarentena según estrategia de urgencia', () => {
    const ctx = createDefaultPrioridadRescateContext();

    const baja = ctx.evaluarPrioridad(UrgenciaRescate.Baja);
    const critica = ctx.evaluarPrioridad(UrgenciaRescate.Critica);

    expect(baja.sla_minutos).toBe(1440);
    expect(baja.requiere_cuarentena_inmediata).toBe(false);
    expect(critica.sla_minutos).toBe(15);
    expect(critica.requiere_cuarentena_inmediata).toBe(true);
    expect(critica.notificar_coordinador).toBe(true);
  });

  it('Módulo 1 (AnimalTransitionContext): valida FSM + guardas por estrategia de estado destino', () => {
    const ctx = createDefaultAnimalTransitionContext();

    expect(() =>
      ctx.assertTransition(EstadoAnimal.EnTratamiento, {
        estado_actual: EstadoAnimal.EnCuarentena,
        tiene_ficha_identificacion: false,
        tiene_evaluacion_conductual: true,
        tiene_alta_medica_vigente: false,
        solicitudes_aprobadas_count: 0,
        tiene_contrato_firmado: false,
        hitos_cumplidos_count: 0,
        alertas_abiertas_count: 0,
        tiene_revocatoria_ejecutada: false,
      }),
    ).toThrow(DomainValidationError);

    expect(() =>
      ctx.assertTransition(EstadoAnimal.ListoParaAdopcion, {
        estado_actual: EstadoAnimal.EnCuarentena,
        tiene_ficha_identificacion: true,
        tiene_evaluacion_conductual: true,
        tiene_alta_medica_vigente: true,
        solicitudes_aprobadas_count: 0,
        tiene_contrato_firmado: false,
        hitos_cumplidos_count: 0,
        alertas_abiertas_count: 0,
        tiene_revocatoria_ejecutada: false,
      }),
    ).toThrow(InvalidStateTransitionError);

    expect(() =>
      ctx.assertTransition(EstadoAnimal.CerradoExitoso, {
        estado_actual: EstadoAnimal.Adoptado,
        tiene_ficha_identificacion: true,
        tiene_evaluacion_conductual: true,
        tiene_alta_medica_vigente: true,
        solicitudes_aprobadas_count: 1,
        tiene_contrato_firmado: true,
        hitos_cumplidos_count: 3,
        alertas_abiertas_count: 0,
        tiene_revocatoria_ejecutada: false,
      }),
    ).not.toThrow();
  });

  it('Módulo 2 (Elegibilidad y Ranking): filtra y reordena hogares según estrategia elegida y permite reglas custom (OCP)', () => {
    const elegibilidad = createDefaultElegibilidadHogarContext();
    const ranking = createDefaultRankingHogarContext();

    const animal = {
      especie: EspecieAnimal.Perro,
      estado_actual: EstadoAnimal.EnCuarentena,
      edad_estimada_meses: 6,
      requiere_patio_cerrado: true,
      zona_rescate: 'Equipetrol',
    };

    const hogares = [
      {
        id: 'h-sin-cuarentena',
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
        capacidad_maxima_total: 3,
        cupos_ocupados_actuales: 0,
        acepta_perros: true,
        acepta_gatos: false,
        acepta_cuarentena: false,
        acepta_cachorros: true,
        tiene_patio_cerrado: true,
        zona_domicilio: 'Equipetrol',
      },
      {
        id: 'h-mas-cupo',
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
        capacidad_maxima_total: 5,
        cupos_ocupados_actuales: 1,
        acepta_perros: true,
        acepta_gatos: true,
        acepta_cuarentena: true,
        acepta_cachorros: true,
        tiene_patio_cerrado: true,
        zona_domicilio: 'Plan 3000',
      },
      {
        id: 'h-misma-zona',
        estado_habilitacion: EstadoHabilitacionHogar.Activo,
        capacidad_maxima_total: 2,
        cupos_ocupados_actuales: 1,
        acepta_perros: true,
        acepta_gatos: false,
        acepta_cuarentena: true,
        acepta_cachorros: true,
        tiene_patio_cerrado: true,
        zona_domicilio: 'Equipetrol',
      },
    ];

    const elegibles = elegibilidad.filtrarElegibles(animal, hogares);
    expect(elegibles.map((h) => h.id)).toEqual(['h-mas-cupo', 'h-misma-zona']);

    expect(ranking.ordenar('MayorCupoLibre', animal, elegibles)[0].id).toBe(
      'h-mas-cupo',
    );
    expect(ranking.ordenar('MismaZona', animal, elegibles)[0].id).toBe(
      'h-misma-zona',
    );

    elegibilidad.register({
      key: 'SoloPlan3000Test',
      check: (_a, h) =>
        h.zona_domicilio === 'Plan 3000' ? null : 'Solo zona piloto Plan 3000',
    });
    expect(elegibilidad.filtrarElegibles(animal, hogares).map((h) => h.id)).toEqual([
      'h-mas-cupo',
    ]);
  });

  it('Módulo 3 (EsterilizacionPolicyContext y ProtocoloEspecieContext): excluye Esterilizacion de vacunas obligatorias', () => {
    const esterCtx = createDefaultEsterilizacionPolicyContext();
    expect(
      esterCtx.validate(2, {
        estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        motivo_exencion_temporal: 'Cachorro de 2 meses',
        fecha_compromiso_diferido: '2027-03-01',
      }),
    ).toEqual([]);

    expect(
      esterCtx.validate(8, {
        estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        motivo_exencion_temporal: 'Exención inválida',
        fecha_compromiso_diferido: '2027-03-01',
      }).length,
    ).toBeGreaterThan(0);

    const protoCtx = createDefaultProtocoloEspecieContext();
    const requisitos = [
      {
        id: 'p1',
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Vacuna Séxtuple',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 2,
        es_obligatorio_adopcion: true,
        orden_secuencia: 1,
      },
      {
        id: 'p2',
        especie: EspecieAnimal.Perro,
        nombre_requisito: 'Esterilización quirúrgica',
        tipo_requisito: TipoRequisitoSanitario.Esterilizacion,
        edad_minima_meses: 4,
        es_obligatorio_adopcion: true,
        orden_secuencia: 2,
      },
      {
        id: 'g1',
        especie: EspecieAnimal.Gato,
        nombre_requisito: 'Triple Felina',
        tipo_requisito: TipoRequisitoSanitario.Vacuna,
        edad_minima_meses: 2,
        es_obligatorio_adopcion: true,
        orden_secuencia: 1,
      },
    ];

    const obligatoriosPerro = protoCtx
      .resolve(EspecieAnimal.Perro)
      .obtenerObligatoriosNoQuirurgicos(requisitos, 12);

    expect(obligatoriosPerro.map((r) => r.id)).toEqual(['p1']);
  });

  it('Módulo 4 (PerfilEvaluacionAdopcionContext y proyección QR): intercambia perfil Estandar vs AltaEnergia y oculta PII', () => {
    const perfilCtx = createDefaultPerfilEvaluacionContext();
    const conducta = { requiere_patio_cerrado: false, apto_con_ninos: true };
    const cuestionario = {
      tipo_vivienda: TipoVivienda.Departamento,
      es_vivienda_propia: true,
      autorizacion_arrendador: false,
      tiene_cerramiento: false,
      hay_ninos_menores: false,
      horas_solo_al_dia: 6,
      presupuesto_mensual_estimado: 500,
    };

    const estandar = evaluarCompatibilidadAdopcion(conducta, cuestionario, 'Estandar');
    const altaEnergia = evaluarCompatibilidadAdopcion(
      conducta,
      cuestionario,
      'AltaEnergia',
    );

    expect(perfilCtx.listKeys()).toEqual(['Estandar', 'AltaEnergia']);
    expect(estandar.puntaje_idoneidad).toBeGreaterThanOrEqual(70);
    expect(estandar.estado_solicitud).toBe(
      EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
    );
    expect(altaEnergia.puntaje_idoneidad).toBeLessThan(75);
    expect(altaEnergia.estado_solicitud).toBe(EstadoSolicitudAdopcion.Rechazada);

    const publico = proyectarContratoPublicoQr({
      numero_contrato: 'CTR-2026-000100',
      codigo_unico_animal: 'SCZ-2026-0001',
      estado_contrato: 'Vigente',
      fecha_entrega_animal: '2026-12-21',
    });

    expect(publico).toEqual({
      numero_contrato: 'CTR-2026-000100',
      codigo_unico_animal: 'SCZ-2026-0001',
      estado_contrato: 'Vigente',
      fecha_entrega_animal: '2026-12-21',
      verificado: true,
    });
    expect(Object.keys(publico)).not.toContain('ci_documento');
    expect(Object.keys(publico)).not.toContain('telefono_contacto');
    expect(Object.keys(publico)).not.toContain('direccion_domicilio');
  });

  it('Módulo 5 (AlertaBienestarContext y CalendarioHitosContext): clasifica severidad y genera 3 hitos válidos', () => {
    const alertas = createDefaultAlertaBienestarContext();

    const atrasoAlto = alertas.resolve(OrigenAlertaBienestar.AtrasoHito).evaluar({
      origen_alerta: OrigenAlertaBienestar.AtrasoHito,
      dias_atraso: 8,
    });
    expect(atrasoAlto.generar_alerta).toBe(true);
    expect(atrasoAlto.severidad).toBe(SeveridadAlerta.Alta);
    expect(atrasoAlto.habilitar_revocatoria).toBe(true);

    const critica = alertas
      .resolve(OrigenAlertaBienestar.CalificacionDeficiente)
      .evaluar({
        origen_alerta: OrigenAlertaBienestar.CalificacionDeficiente,
        calificacion_general: CalificacionGeneralVisita.Critico,
      });
    expect(critica.severidad).toBe(SeveridadAlerta.Critica);

    const optimo = alertas
      .resolve(OrigenAlertaBienestar.CalificacionDeficiente)
      .evaluar({
        origen_alerta: OrigenAlertaBienestar.CalificacionDeficiente,
        calificacion_general: CalificacionGeneralVisita.Optimo,
      });
    expect(optimo.generar_alerta).toBe(false);

    const hitosCtx = createDefaultCalendarioHitosContext();
    const estandar = hitosCtx
      .resolve('Estandar30_90_180')
      .generarHitos('2026-01-01');
    expect(estandar.map((h) => h.numero_hito)).toEqual([1, 2, 3]);
    expect(estandar[0].fecha_programada).toBe('2026-01-31');
    expect(estandar[0].fecha_limite_tolerancia).toBe('2026-02-07');

    const intensivo = hitosCtx
      .resolve('IntensivoCachorro')
      .generarHitos('2026-01-01');
    expect(intensivo[0].fecha_programada).toBe('2026-01-16');
    expect(intensivo[0].fecha_limite_tolerancia).toBe('2026-01-21');
  });
});
