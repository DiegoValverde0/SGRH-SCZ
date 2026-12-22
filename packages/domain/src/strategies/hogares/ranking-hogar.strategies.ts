import { EstadoAnimal } from '../../enums';
import { NamedStrategy, StrategyRegistry } from '../strategy';
import {
  AnimalParaHogar,
  HogarTemporalCandidato,
} from './elegibilidad-hogar.strategies';

export const TipoRankingHogar = {
  MayorCupoLibre: 'MayorCupoLibre',
  MismaZona: 'MismaZona',
  PrioridadCuarentena: 'PrioridadCuarentena',
} as const;
export type TipoRankingHogar =
  (typeof TipoRankingHogar)[keyof typeof TipoRankingHogar];

export type AnimalParaRankingHogar = AnimalParaHogar & {
  readonly zona_rescate?: string | null;
};

export interface RankingHogarStrategy extends NamedStrategy<TipoRankingHogar> {
  score(animal: AnimalParaRankingHogar, hogar: HogarTemporalCandidato): number;
}

function calcularCupoLibre(hogar: HogarTemporalCandidato): number {
  return Math.max(0, hogar.capacidad_maxima_total - hogar.cupos_ocupados_actuales);
}

function normalizarZona(zona: string | null | undefined): string {
  return (zona ?? '').trim().toLowerCase();
}

export class MayorCupoLibreRankingStrategy implements RankingHogarStrategy {
  readonly key = TipoRankingHogar.MayorCupoLibre;

  score(
    _animal: AnimalParaRankingHogar,
    hogar: HogarTemporalCandidato,
  ): number {
    return calcularCupoLibre(hogar);
  }
}

export class MismaZonaRankingStrategy implements RankingHogarStrategy {
  readonly key = TipoRankingHogar.MismaZona;

  score(animal: AnimalParaRankingHogar, hogar: HogarTemporalCandidato): number {
    const cupoLibre = Math.min(calcularCupoLibre(hogar), 99);
    const zonaRescate = normalizarZona(animal.zona_rescate);
    const zonaHogar = normalizarZona(hogar.zona_domicilio);
    const mismaZona = zonaRescate.length > 0 && zonaRescate === zonaHogar;
    return mismaZona ? 100 + cupoLibre : cupoLibre;
  }
}

export class PrioridadCuarentenaRankingStrategy
  implements RankingHogarStrategy
{
  readonly key = TipoRankingHogar.PrioridadCuarentena;

  score(animal: AnimalParaRankingHogar, hogar: HogarTemporalCandidato): number {
    const cupoLibre = Math.min(calcularCupoLibre(hogar), 99);
    if (animal.estado_actual === EstadoAnimal.EnCuarentena) {
      return hogar.acepta_cuarentena ? 100 + cupoLibre : 0;
    }
    // Para animales fuera de cuarentena, reserva prioritariamente hogares de cuarentena.
    return hogar.acepta_cuarentena ? cupoLibre : 50 + cupoLibre;
  }
}

export class RankingHogarContext extends StrategyRegistry<
  TipoRankingHogar,
  RankingHogarStrategy
> {
  ordenar<THogar extends HogarTemporalCandidato>(
    tipo: TipoRankingHogar,
    animal: AnimalParaRankingHogar,
    hogares: readonly THogar[],
  ): THogar[] {
    const strategy = this.resolve(tipo);
    return [...hogares].sort(
      (a, b) => strategy.score(animal, b) - strategy.score(animal, a),
    );
  }
}

export function createDefaultRankingHogarContext(): RankingHogarContext {
  return new RankingHogarContext([
    new MayorCupoLibreRankingStrategy(),
    new MismaZonaRankingStrategy(),
    new PrioridadCuarentenaRankingStrategy(),
  ]);
}
