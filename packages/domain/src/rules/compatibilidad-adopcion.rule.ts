import {
  ConductaAnimalCompatibilidad,
  CuestionarioCompatibilidadInput,
  PerfilEvaluacionAdopcion,
  ResultadoCompatibilidadAdopcion,
  UMBRAL_IDONEIDAD_MINIMO,
  createDefaultPerfilEvaluacionContext,
} from '../strategies/adopcion/scoring-adopcion.strategies';

export { UMBRAL_IDONEIDAD_MINIMO };
export type {
  ConductaAnimalCompatibilidad,
  CuestionarioCompatibilidadInput,
  ResultadoCompatibilidadAdopcion,
};

const defaultPerfilEvaluacionContext = createDefaultPerfilEvaluacionContext();

/**
 * Evalúa la compatibilidad hogar-animal y calcula el puntaje de idoneidad (0..100)
 * conforme a RN-03 y RF-10 delegando en PerfilEvaluacionAdopcionContext.
 */
export function evaluarCompatibilidadAdopcion(
  conducta: ConductaAnimalCompatibilidad,
  cuestionario: CuestionarioCompatibilidadInput,
  perfil: PerfilEvaluacionAdopcion = PerfilEvaluacionAdopcion.Estandar,
): ResultadoCompatibilidadAdopcion {
  return defaultPerfilEvaluacionContext.evaluar(perfil, {
    conducta,
    cuestionario,
  });
}
