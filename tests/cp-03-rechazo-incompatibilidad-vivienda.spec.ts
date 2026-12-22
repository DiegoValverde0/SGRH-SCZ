import { describe, expect, it } from '@jest/globals';
import {
  EstadoSolicitudAdopcion,
  TipoVivienda,
  UMBRAL_IDONEIDAD_MINIMO,
  evaluarCompatibilidadAdopcion,
} from '@sgrh/domain';

describe('CP-03 (Mód. 4 / RN-03): Rechazo automático por incompatibilidad de vivienda', () => {
  it('rechaza automáticamente cuando el animal requiere patio cerrado y la vivienda no tiene cerramiento (incluso con presupuesto alto)', () => {
    const resultado = evaluarCompatibilidadAdopcion(
      {
        requiere_patio_cerrado: true,
        apto_con_ninos: true,
      },
      {
        tipo_vivienda: TipoVivienda.Casa,
        es_vivienda_propia: true,
        autorizacion_arrendador: true,
        tiene_cerramiento: false,
        hay_ninos_menores: false,
        horas_solo_al_dia: 2,
        presupuesto_mensual_estimado: 1500,
        otras_mascotas_detalle: null,
      },
    );

    expect(resultado.compatible).toBe(false);
    expect(resultado.estado_solicitud).toBe(EstadoSolicitudAdopcion.Rechazada);
    expect(resultado.motivo_rechazo?.toLowerCase()).toContain('cerramiento');
  });

  it('rechaza automáticamente cuando el animal no es apto con niños y hay menores en el hogar', () => {
    const resultado = evaluarCompatibilidadAdopcion(
      {
        requiere_patio_cerrado: false,
        apto_con_ninos: false,
      },
      {
        tipo_vivienda: TipoVivienda.Casa,
        es_vivienda_propia: true,
        autorizacion_arrendador: true,
        tiene_cerramiento: true,
        hay_ninos_menores: true,
        horas_solo_al_dia: 3,
        presupuesto_mensual_estimado: 800,
        otras_mascotas_detalle: null,
      },
    );

    expect(resultado.compatible).toBe(false);
    expect(resultado.estado_solicitud).toBe(EstadoSolicitudAdopcion.Rechazada);
    expect(resultado.motivo_rechazo?.toLowerCase()).toContain('niños');
  });

  it('aprueba evaluación de cuestionario cuando es compatible y alcanza o supera el umbral mínimo de 70 puntos', () => {
    const resultado = evaluarCompatibilidadAdopcion(
      {
        requiere_patio_cerrado: true,
        apto_con_ninos: true,
        apto_con_perros: true,
        apto_con_gatos: true,
      },
      {
        tipo_vivienda: TipoVivienda.Casa,
        es_vivienda_propia: true,
        autorizacion_arrendador: true,
        tiene_cerramiento: true,
        hay_ninos_menores: false,
        horas_solo_al_dia: 4,
        presupuesto_mensual_estimado: 650,
        otras_mascotas_detalle: 'Ninguna',
      },
    );

    expect(resultado.puntaje_idoneidad).toBeGreaterThanOrEqual(UMBRAL_IDONEIDAD_MINIMO);
    expect(resultado.compatible).toBe(true);
    expect(resultado.estado_solicitud).toBe(
      EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
    );
    expect(resultado.motivo_rechazo).toBeNull();
  });

  it('rechaza cuando no hay incompatibilidad dura pero puntaje_idoneidad es menor a 70', () => {
    const resultado = evaluarCompatibilidadAdopcion(
      {
        requiere_patio_cerrado: false,
        apto_con_ninos: true,
      },
      {
        tipo_vivienda: TipoVivienda.Departamento,
        es_vivienda_propia: false,
        autorizacion_arrendador: false,
        tiene_cerramiento: false,
        hay_ninos_menores: false,
        horas_solo_al_dia: 12,
        presupuesto_mensual_estimado: 100,
        otras_mascotas_detalle: null,
      },
    );

    expect(resultado.puntaje_idoneidad).toBeLessThan(UMBRAL_IDONEIDAD_MINIMO);
    expect(resultado.compatible).toBe(false);
    expect(resultado.estado_solicitud).toBe(EstadoSolicitudAdopcion.Rechazada);
    expect(resultado.motivo_rechazo).toBeTruthy();
  });
});
