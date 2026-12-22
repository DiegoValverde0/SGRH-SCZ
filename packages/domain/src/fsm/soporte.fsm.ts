import { EstadoAlertaBienestar, EstadoReporteRescate } from '../enums';
import { InvalidStateTransitionError } from '../errors';

export const TRANSICIONES_REPORTE_RESCATE: Record<
  EstadoReporteRescate,
  readonly EstadoReporteRescate[]
> = {
  [EstadoReporteRescate.Pendiente]: [
    EstadoReporteRescate.EnAtencion,
    EstadoReporteRescate.Rescatado,
    EstadoReporteRescate.CerradoSinHallazgo,
    EstadoReporteRescate.Cancelado,
  ],
  [EstadoReporteRescate.EnAtencion]: [
    EstadoReporteRescate.Rescatado,
    EstadoReporteRescate.CerradoSinHallazgo,
    EstadoReporteRescate.Cancelado,
  ],
  [EstadoReporteRescate.Rescatado]: [],
  [EstadoReporteRescate.CerradoSinHallazgo]: [],
  [EstadoReporteRescate.Cancelado]: [],
};

export function assertTransicionReporteRescate(
  actual: EstadoReporteRescate,
  siguiente: EstadoReporteRescate,
): void {
  if (!TRANSICIONES_REPORTE_RESCATE[actual].includes(siguiente)) {
    throw new InvalidStateTransitionError(
      actual,
      siguiente,
      `Transición de ReporteRescate no permitida: ${actual} -> ${siguiente}.`,
    );
  }
}

export const TRANSICIONES_ALERTA_BIENESTAR: Record<
  EstadoAlertaBienestar,
  readonly EstadoAlertaBienestar[]
> = {
  [EstadoAlertaBienestar.Abierta]: [
    EstadoAlertaBienestar.EnInvestigacion,
    EstadoAlertaBienestar.Resuelta,
    EstadoAlertaBienestar.EscaladaRevocatoria,
  ],
  [EstadoAlertaBienestar.EnInvestigacion]: [
    EstadoAlertaBienestar.Resuelta,
    EstadoAlertaBienestar.EscaladaRevocatoria,
  ],
  [EstadoAlertaBienestar.Resuelta]: [],
  [EstadoAlertaBienestar.EscaladaRevocatoria]: [],
};

export function assertTransicionAlertaBienestar(
  actual: EstadoAlertaBienestar,
  siguiente: EstadoAlertaBienestar,
): void {
  if (!TRANSICIONES_ALERTA_BIENESTAR[actual].includes(siguiente)) {
    throw new InvalidStateTransitionError(
      actual,
      siguiente,
      `Transición de AlertaRiesgoBienestar no permitida: ${actual} -> ${siguiente}.`,
    );
  }
}
