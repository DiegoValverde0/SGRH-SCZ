import { EstadoAnimal } from '../enums';
import { DomainValidationError } from '../errors';
import {
  EsterilizacionPolicyContext,
  RegistroEsterilizacionInput,
  createDefaultEsterilizacionPolicyContext,
} from '../strategies/sanitario/esterilizacion.strategies';

export type { RegistroEsterilizacionInput };

export interface ValidarAltaMedicaInput {
  readonly estado_actual: EstadoAnimal;
  readonly edad_estimada_meses: number;
  readonly requisitos_obligatorios_ids: readonly string[];
  readonly requisitos_aplicados_ids: readonly string[];
  readonly registro_esterilizacion?: RegistroEsterilizacionInput | null;
}

export interface ResultadoAltaMedica {
  readonly apto: true;
  readonly estado_siguiente: typeof EstadoAnimal.ListoParaAdopcion;
}

const defaultEsterilizacionPolicyContext =
  createDefaultEsterilizacionPolicyContext();

/**
 * Valida la regla RN-01 / RF-08 / RF-09 antes de emitir AltaMedicaAdopcion.
 * Requiere estado EnTratamiento, todos los protocolos obligatorios distintos de
 * Esterilizacion aplicados y un RegistroEsterilizacion consistente.
 */
export function validarEmisionAltaMedica(
  input: ValidarAltaMedicaInput,
  esterilizacionContext: EsterilizacionPolicyContext = defaultEsterilizacionPolicyContext,
): ResultadoAltaMedica {
  const errores: string[] = [];

  if (input.estado_actual !== EstadoAnimal.EnTratamiento) {
    errores.push(
      `El animal debe encontrarse en estado ${EstadoAnimal.EnTratamiento} para emitir el alta médica (actual: ${input.estado_actual}).`,
    );
  }

  const aplicados = new Set(input.requisitos_aplicados_ids);
  const faltantes = input.requisitos_obligatorios_ids.filter(
    (requisitoId) => !aplicados.has(requisitoId),
  );
  if (faltantes.length > 0) {
    errores.push(
      `Existen requisitos sanitarios obligatorios pendientes de aplicación: ${faltantes.join(', ')}.`,
    );
  }

  const registro = input.registro_esterilizacion;
  if (!registro) {
    errores.push(
      'Falta RegistroEsterilizacion obligatorio (RN-01): no es posible emitir AltaMedicaAdopcion sin esterilización realizada o exención formal.',
    );
  } else {
    errores.push(
      ...esterilizacionContext.validate(input.edad_estimada_meses, registro),
    );
  }

  if (errores.length > 0) {
    throw new DomainValidationError(errores[0], errores);
  }

  return {
    apto: true,
    estado_siguiente: EstadoAnimal.ListoParaAdopcion,
  };
}
