import { EstadoSolicitudAdopcion } from '../enums';
import { InvalidStateTransitionError } from '../errors';

export const TRANSICIONES_SOLICITUD_ADOPCION: Record<
  EstadoSolicitudAdopcion,
  readonly EstadoSolicitudAdopcion[]
> = {
  [EstadoSolicitudAdopcion.Recibida]: [
    EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
    EstadoSolicitudAdopcion.Rechazada,
    EstadoSolicitudAdopcion.CanceladaPorAdopcion,
    EstadoSolicitudAdopcion.Retirada,
  ],
  [EstadoSolicitudAdopcion.EnEvaluacionCuestionario]: [
    EstadoSolicitudAdopcion.VisitaProgramada,
    EstadoSolicitudAdopcion.Rechazada,
    EstadoSolicitudAdopcion.CanceladaPorAdopcion,
    EstadoSolicitudAdopcion.Retirada,
  ],
  [EstadoSolicitudAdopcion.VisitaProgramada]: [
    EstadoSolicitudAdopcion.Aprobada,
    EstadoSolicitudAdopcion.Rechazada,
    EstadoSolicitudAdopcion.CanceladaPorAdopcion,
    EstadoSolicitudAdopcion.Retirada,
  ],
  [EstadoSolicitudAdopcion.Aprobada]: [
    EstadoSolicitudAdopcion.ContratoFirmado,
    EstadoSolicitudAdopcion.Retirada,
  ],
  [EstadoSolicitudAdopcion.ContratoFirmado]: [],
  [EstadoSolicitudAdopcion.Rechazada]: [],
  [EstadoSolicitudAdopcion.CanceladaPorAdopcion]: [],
  [EstadoSolicitudAdopcion.Retirada]: [],
};

export function puedeTransicionarSolicitud(
  actual: EstadoSolicitudAdopcion,
  siguiente: EstadoSolicitudAdopcion,
): boolean {
  return TRANSICIONES_SOLICITUD_ADOPCION[actual].includes(siguiente);
}

export function assertTransicionSolicitud(
  actual: EstadoSolicitudAdopcion,
  siguiente: EstadoSolicitudAdopcion,
): void {
  if (!puedeTransicionarSolicitud(actual, siguiente)) {
    throw new InvalidStateTransitionError(
      actual,
      siguiente,
      `Transición de SolicitudAdopcion no permitida: ${actual} -> ${siguiente}.`,
    );
  }
}
