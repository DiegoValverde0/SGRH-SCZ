import { describe, expect, it } from '@jest/globals';
import {
  DomainValidationError,
  EstadoAnimal,
  EstadoProcedimientoEsterilizacion,
  validarEmisionAltaMedica,
} from '@sgrh/domain';

describe('CP-01 (Mód. 3 / RN-01): Bloqueo de alta médica sin esterilización', () => {
  const requisitosObligatorios = [
    'proto-vacuna-sextuple',
    'proto-vacuna-antirrabica',
    'proto-desparasitacion',
  ];

  it('rechaza alta médica de animal adulto en EnTratamiento sin RegistroEsterilizacion y conserva estado EnTratamiento', () => {
    let estadoAnimal: EstadoAnimal = EstadoAnimal.EnTratamiento;
    let errorCapturado: unknown;

    try {
      const resultado = validarEmisionAltaMedica({
        estado_actual: estadoAnimal,
        edad_estimada_meses: 18,
        requisitos_obligatorios_ids: requisitosObligatorios,
        requisitos_aplicados_ids: [...requisitosObligatorios],
        registro_esterilizacion: null,
      });
      estadoAnimal = resultado.estado_siguiente;
    } catch (error) {
      errorCapturado = error;
    }

    expect(errorCapturado).toBeInstanceOf(DomainValidationError);
    const domainError = errorCapturado as DomainValidationError;
    expect(domainError.statusCode).toBe(422);
    expect(domainError.code).toBe('DOMAIN_VALIDATION_ERROR');
    expect(domainError.message).toContain('RegistroEsterilizacion');
    expect(estadoAnimal).toBe(EstadoAnimal.EnTratamiento);
  });

  it('permite emitir alta médica a cachorro menor de 4 meses con ExentoPorEdad, motivo y fecha_compromiso_diferido', () => {
    const resultado = validarEmisionAltaMedica({
      estado_actual: EstadoAnimal.EnTratamiento,
      edad_estimada_meses: 3,
      requisitos_obligatorios_ids: requisitosObligatorios,
      requisitos_aplicados_ids: [...requisitosObligatorios],
      registro_esterilizacion: {
        estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
        motivo_exencion_temporal: 'Cachorro menor a 4 meses según criterio veterinario.',
        fecha_compromiso_diferido: new Date('2026-08-15T00:00:00.000Z'),
      },
    });

    expect(resultado).toEqual({
      apto: true,
      estado_siguiente: EstadoAnimal.ListoParaAdopcion,
    });
  });

  it('permite emitir alta médica a animal adulto con esterilización Realizada y fecha_cirugia válida', () => {
    const resultado = validarEmisionAltaMedica({
      estado_actual: EstadoAnimal.EnTratamiento,
      edad_estimada_meses: 24,
      requisitos_obligatorios_ids: requisitosObligatorios,
      requisitos_aplicados_ids: [...requisitosObligatorios],
      registro_esterilizacion: {
        estado_procedimiento: EstadoProcedimientoEsterilizacion.Realizada,
        fecha_cirugia: new Date('2026-04-01T14:00:00.000Z'),
      },
    });

    expect(resultado.apto).toBe(true);
    expect(resultado.estado_siguiente).toBe(EstadoAnimal.ListoParaAdopcion);
  });

  it('bloquea ExentoPorEdad en animal adulto (>= 4 meses)', () => {
    expect(() =>
      validarEmisionAltaMedica({
        estado_actual: EstadoAnimal.EnTratamiento,
        edad_estimada_meses: 4,
        requisitos_obligatorios_ids: requisitosObligatorios,
        requisitos_aplicados_ids: [...requisitosObligatorios],
        registro_esterilizacion: {
          estado_procedimiento: EstadoProcedimientoEsterilizacion.ExentoPorEdad,
          motivo_exencion_temporal: 'Intento indebido de exención etaria',
          fecha_compromiso_diferido: new Date('2026-09-01T00:00:00.000Z'),
        },
      }),
    ).toThrow(DomainValidationError);
  });

  it('bloquea alta médica cuando falta una vacuna obligatoria del protocolo', () => {
    expect(() =>
      validarEmisionAltaMedica({
        estado_actual: EstadoAnimal.EnTratamiento,
        edad_estimada_meses: 18,
        requisitos_obligatorios_ids: requisitosObligatorios,
        requisitos_aplicados_ids: ['proto-vacuna-sextuple', 'proto-desparasitacion'],
        registro_esterilizacion: {
          estado_procedimiento: EstadoProcedimientoEsterilizacion.Realizada,
          fecha_cirugia: new Date('2026-04-01T14:00:00.000Z'),
        },
      }),
    ).toThrow(DomainValidationError);
  });

  it('bloquea alta médica si el animal no se encuentra en estado EnTratamiento', () => {
    expect(() =>
      validarEmisionAltaMedica({
        estado_actual: EstadoAnimal.EnCuarentena,
        edad_estimada_meses: 18,
        requisitos_obligatorios_ids: requisitosObligatorios,
        requisitos_aplicados_ids: [...requisitosObligatorios],
        registro_esterilizacion: {
          estado_procedimiento: EstadoProcedimientoEsterilizacion.Realizada,
          fecha_cirugia: new Date('2026-04-01T14:00:00.000Z'),
        },
      }),
    ).toThrow(DomainValidationError);
  });
});
