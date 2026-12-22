import { UrgenciaRescate } from '../../enums';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export interface PrioridadRescateResultado {
  readonly urgencia: UrgenciaRescate;
  readonly sla_minutos: number;
  readonly nivel_prioridad: number;
  readonly requiere_cuarentena_inmediata: boolean;
  readonly notificar_coordinador: boolean;
  readonly recomendacion_operativa: string;
}

export interface PrioridadRescateStrategy
  extends NamedStrategy<UrgenciaRescate> {
  evaluate(): PrioridadRescateResultado;
}

export class BajaPrioridadStrategy implements PrioridadRescateStrategy {
  readonly key = UrgenciaRescate.Baja;

  evaluate(): PrioridadRescateResultado {
    return {
      urgencia: UrgenciaRescate.Baja,
      sla_minutos: 1440,
      nivel_prioridad: 1,
      requiere_cuarentena_inmediata: false,
      notificar_coordinador: false,
      recomendacion_operativa:
        'Programar verificación en ruta estándar dentro de las próximas 24 horas.',
    };
  }
}

export class MediaPrioridadStrategy implements PrioridadRescateStrategy {
  readonly key = UrgenciaRescate.Media;

  evaluate(): PrioridadRescateResultado {
    return {
      urgencia: UrgenciaRescate.Media,
      sla_minutos: 480,
      nivel_prioridad: 2,
      requiere_cuarentena_inmediata: false,
      notificar_coordinador: false,
      recomendacion_operativa:
        'Asignar equipo de rescate y confirmar ubicación dentro de las próximas 8 horas.',
    };
  }
}

export class AltaPrioridadStrategy implements PrioridadRescateStrategy {
  readonly key = UrgenciaRescate.Alta;

  evaluate(): PrioridadRescateResultado {
    return {
      urgencia: UrgenciaRescate.Alta,
      sla_minutos: 120,
      nivel_prioridad: 3,
      requiere_cuarentena_inmediata: false,
      notificar_coordinador: true,
      recomendacion_operativa:
        'Despachar patrulla prioritaria en máximo 2 horas y notificar al coordinador de rescates.',
    };
  }
}

export class CriticaPrioridadStrategy implements PrioridadRescateStrategy {
  readonly key = UrgenciaRescate.Critica;

  evaluate(): PrioridadRescateResultado {
    return {
      urgencia: UrgenciaRescate.Critica,
      sla_minutos: 15,
      nivel_prioridad: 4,
      requiere_cuarentena_inmediata: true,
      notificar_coordinador: true,
      recomendacion_operativa:
        'Despacho inmediato en máximo 15 minutos, alerta al coordinador y preparación de cuarentena de urgencia.',
    };
  }
}

export class PrioridadRescateContext extends StrategyRegistry<
  UrgenciaRescate,
  PrioridadRescateStrategy
> {
  evaluarPrioridad(urgencia: UrgenciaRescate): PrioridadRescateResultado {
    return this.resolve(urgencia).evaluate();
  }
}

export function createDefaultPrioridadRescateContext(): PrioridadRescateContext {
  return new PrioridadRescateContext([
    new BajaPrioridadStrategy(),
    new MediaPrioridadStrategy(),
    new AltaPrioridadStrategy(),
    new CriticaPrioridadStrategy(),
  ]);
}
