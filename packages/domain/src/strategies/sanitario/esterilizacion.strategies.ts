import { EstadoProcedimientoEsterilizacion } from '../../enums';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export interface RegistroEsterilizacionInput {
  readonly estado_procedimiento: EstadoProcedimientoEsterilizacion;
  readonly fecha_cirugia?: Date | string | null;
  readonly motivo_exencion_temporal?: string | null;
  readonly fecha_compromiso_diferido?: Date | string | null;
}

export interface ValidacionEsterilizacionInput {
  readonly edad_estimada_meses: number;
  readonly registro: RegistroEsterilizacionInput;
}

export interface EsterilizacionPolicyStrategy
  extends NamedStrategy<EstadoProcedimientoEsterilizacion> {
  validate(input: ValidacionEsterilizacionInput): string[];
}

export function tieneFechaValida(
  valor: Date | string | null | undefined,
): boolean {
  if (valor === null || valor === undefined) {
    return false;
  }
  if (typeof valor === 'string' && valor.trim().length === 0) {
    return false;
  }
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return !Number.isNaN(fecha.getTime());
}

function tieneTextoNoVacio(valor: string | null | undefined): boolean {
  return typeof valor === 'string' && valor.trim().length > 0;
}

export class EsterilizacionRealizadaStrategy
  implements EsterilizacionPolicyStrategy
{
  readonly key = EstadoProcedimientoEsterilizacion.Realizada;

  validate(input: ValidacionEsterilizacionInput): string[] {
    if (!tieneFechaValida(input.registro.fecha_cirugia)) {
      return [
        'El RegistroEsterilizacion con estado Realizada exige una fecha_cirugia válida.',
      ];
    }
    return [];
  }
}

export class ExentoPorEdadStrategy implements EsterilizacionPolicyStrategy {
  readonly key = EstadoProcedimientoEsterilizacion.ExentoPorEdad;

  validate(input: ValidacionEsterilizacionInput): string[] {
    const errores: string[] = [];
    if (input.edad_estimada_meses >= 4) {
      errores.push(
        `La exención etaria (ExentoPorEdad) solo es válida para cachorros menores de 4 meses (edad actual: ${input.edad_estimada_meses} meses).`,
      );
    }
    if (!tieneTextoNoVacio(input.registro.motivo_exencion_temporal)) {
      errores.push(
        'La exención ExentoPorEdad exige motivo_exencion_temporal no vacío.',
      );
    }
    if (!tieneFechaValida(input.registro.fecha_compromiso_diferido)) {
      errores.push(
        'La exención ExentoPorEdad exige una fecha_compromiso_diferido válida.',
      );
    }
    return errores;
  }
}

export class ExentoPorSaludStrategy implements EsterilizacionPolicyStrategy {
  readonly key = EstadoProcedimientoEsterilizacion.ExentoPorSalud;

  validate(input: ValidacionEsterilizacionInput): string[] {
    const errores: string[] = [];
    if (!tieneTextoNoVacio(input.registro.motivo_exencion_temporal)) {
      errores.push(
        'La exención ExentoPorSalud exige motivo_exencion_temporal no vacío.',
      );
    }
    if (!tieneFechaValida(input.registro.fecha_compromiso_diferido)) {
      errores.push(
        'La exención ExentoPorSalud exige una fecha_compromiso_diferido válida.',
      );
    }
    return errores;
  }
}

export class EsterilizacionPolicyContext extends StrategyRegistry<
  EstadoProcedimientoEsterilizacion,
  EsterilizacionPolicyStrategy
> {
  validate(
    edadEstimadaMeses: number,
    registro: RegistroEsterilizacionInput,
  ): string[] {
    if (!this.has(registro.estado_procedimiento)) {
      return ['Estado de procedimiento de esterilización inválido.'];
    }
    return this.resolve(registro.estado_procedimiento).validate({
      edad_estimada_meses: edadEstimadaMeses,
      registro,
    });
  }
}

export function createDefaultEsterilizacionPolicyContext(): EsterilizacionPolicyContext {
  return new EsterilizacionPolicyContext([
    new EsterilizacionRealizadaStrategy(),
    new ExentoPorEdadStrategy(),
    new ExentoPorSaludStrategy(),
  ]);
}
