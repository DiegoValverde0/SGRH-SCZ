import {
  CalificacionGeneralVisita,
  OrigenAlertaBienestar,
  SeveridadAlerta,
} from '../../enums';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export interface AlertaBienestarInput {
  readonly origen_alerta: OrigenAlertaBienestar;
  readonly dias_atraso?: number;
  readonly calificacion_general?: CalificacionGeneralVisita;
  readonly descripcion_externa?: string | null;
  readonly fecha_compromiso_vencida?: Date | string | null;
}

export interface AlertaBienestarDecision {
  readonly generar_alerta: boolean;
  readonly severidad: SeveridadAlerta | null;
  readonly descripcion_riesgo: string | null;
  readonly habilitar_revocatoria: boolean;
}

export interface AlertaBienestarStrategy
  extends NamedStrategy<OrigenAlertaBienestar> {
  evaluar(input: AlertaBienestarInput): AlertaBienestarDecision;
}

const SIN_ALERTA: AlertaBienestarDecision = {
  generar_alerta: false,
  severidad: null,
  descripcion_riesgo: null,
  habilitar_revocatoria: false,
};

export class AtrasoHitoAlertaStrategy implements AlertaBienestarStrategy {
  readonly key = OrigenAlertaBienestar.AtrasoHito;

  evaluar(input: AlertaBienestarInput): AlertaBienestarDecision {
    const diasAtraso = input.dias_atraso ?? 0;

    if (diasAtraso > 21) {
      return {
        generar_alerta: true,
        severidad: SeveridadAlerta.Critica,
        descripcion_riesgo: `Hito de seguimiento con atraso crítico de ${diasAtraso} días (RN-05).`,
        habilitar_revocatoria: true,
      };
    }

    if (diasAtraso > 7) {
      return {
        generar_alerta: true,
        severidad: SeveridadAlerta.Alta,
        descripcion_riesgo: `Hito de seguimiento con atraso de ${diasAtraso} días (supera la tolerancia de 7 días).`,
        habilitar_revocatoria: true,
      };
    }

    return SIN_ALERTA;
  }
}

export class CalificacionDeficienteAlertaStrategy
  implements AlertaBienestarStrategy
{
  readonly key = OrigenAlertaBienestar.CalificacionDeficiente;

  evaluar(input: AlertaBienestarInput): AlertaBienestarDecision {
    if (input.calificacion_general === CalificacionGeneralVisita.Critico) {
      return {
        generar_alerta: true,
        severidad: SeveridadAlerta.Critica,
        descripcion_riesgo:
          'Visita post-adopción con calificación general Critico; requiere intervención inmediata.',
        habilitar_revocatoria: true,
      };
    }

    if (input.calificacion_general === CalificacionGeneralVisita.Deficiente) {
      return {
        generar_alerta: true,
        severidad: SeveridadAlerta.Alta,
        descripcion_riesgo:
          'Visita post-adopción con calificación general Deficiente; requiere seguimiento correctivo.',
        habilitar_revocatoria: true,
      };
    }

    return SIN_ALERTA;
  }
}

export class DenunciaExternaAlertaStrategy implements AlertaBienestarStrategy {
  readonly key = OrigenAlertaBienestar.DenunciaExterna;

  evaluar(input: AlertaBienestarInput): AlertaBienestarDecision {
    const detalle = (input.descripcion_externa ?? '').trim();
    return {
      generar_alerta: true,
      severidad: SeveridadAlerta.Critica,
      descripcion_riesgo:
        detalle.length > 0
          ? `Denuncia externa recibida: ${detalle}`
          : 'Denuncia externa de bienestar animal recibida; requiere verificación inmediata.',
      habilitar_revocatoria: true,
    };
  }
}

export class IncumplimientoEsterilizacionAlertaStrategy
  implements AlertaBienestarStrategy
{
  readonly key = OrigenAlertaBienestar.IncumplimientoEsterilizacion;

  evaluar(input: AlertaBienestarInput): AlertaBienestarDecision {
    const fecha = input.fecha_compromiso_vencida;
    const textoFecha =
      fecha instanceof Date
        ? fecha.toISOString()
        : typeof fecha === 'string' && fecha.trim().length > 0
          ? fecha.trim()
          : null;

    return {
      generar_alerta: true,
      severidad: SeveridadAlerta.Alta,
      descripcion_riesgo: textoFecha
        ? `Incumplimiento del compromiso de esterilización diferida vencido el ${textoFecha} (RN-01 / RN-05).`
        : 'Incumplimiento del compromiso de esterilización diferida (RN-01 / RN-05).',
      habilitar_revocatoria: true,
    };
  }
}

export class AlertaBienestarContext extends StrategyRegistry<
  OrigenAlertaBienestar,
  AlertaBienestarStrategy
> {
  evaluar(input: AlertaBienestarInput): AlertaBienestarDecision {
    return this.resolve(input.origen_alerta).evaluar(input);
  }
}

export function createDefaultAlertaBienestarContext(): AlertaBienestarContext {
  return new AlertaBienestarContext([
    new AtrasoHitoAlertaStrategy(),
    new CalificacionDeficienteAlertaStrategy(),
    new DenunciaExternaAlertaStrategy(),
    new IncumplimientoEsterilizacionAlertaStrategy(),
  ]);
}
