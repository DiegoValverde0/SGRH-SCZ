import {
  EspecieAnimal,
  EstadoAnimal,
  EstadoHabilitacionHogar,
} from '../../enums';
import { DomainValidationError } from '../../errors';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export interface AnimalParaHogar {
  readonly especie: EspecieAnimal;
  readonly estado_actual: EstadoAnimal;
  readonly edad_estimada_meses: number;
  readonly requiere_patio_cerrado: boolean;
  readonly vacunacion_completa?: boolean;
}

export interface HogarTemporalCandidato {
  readonly id: string;
  readonly estado_habilitacion: EstadoHabilitacionHogar;
  readonly capacidad_maxima_total: number;
  readonly cupos_ocupados_actuales: number;
  readonly acepta_perros: boolean;
  readonly acepta_gatos: boolean;
  readonly acepta_cuarentena: boolean;
  readonly acepta_cachorros: boolean;
  readonly tiene_patio_cerrado: boolean;
  readonly zona_domicilio: string;
}

export interface ElegibilidadHogarStrategy extends NamedStrategy<string> {
  check(animal: AnimalParaHogar, hogar: HogarTemporalCandidato): string | null;
}

export class EstadoActivoHogarStrategy implements ElegibilidadHogarStrategy {
  readonly key = 'estado_activo';

  check(_animal: AnimalParaHogar, hogar: HogarTemporalCandidato): string | null {
    if (hogar.estado_habilitacion !== EstadoHabilitacionHogar.Activo) {
      return `El hogar temporal ${hogar.id} no se encuentra Activo (estado actual: ${hogar.estado_habilitacion}).`;
    }
    return null;
  }
}

export class CupoDisponibleHogarStrategy implements ElegibilidadHogarStrategy {
  readonly key = 'cupo_disponible';

  check(_animal: AnimalParaHogar, hogar: HogarTemporalCandidato): string | null {
    if (
      hogar.capacidad_maxima_total <= 0 ||
      hogar.cupos_ocupados_actuales >= hogar.capacidad_maxima_total
    ) {
      return `El hogar temporal ${hogar.id} no tiene cupos disponibles (${hogar.cupos_ocupados_actuales}/${hogar.capacidad_maxima_total}) (RN-02).`;
    }
    return null;
  }
}

export class CompatibilidadEspecieHogarStrategy
  implements ElegibilidadHogarStrategy
{
  readonly key = 'compatibilidad_especie';

  check(animal: AnimalParaHogar, hogar: HogarTemporalCandidato): string | null {
    if (animal.especie === EspecieAnimal.Perro && !hogar.acepta_perros) {
      return `El hogar temporal ${hogar.id} no acepta perros.`;
    }
    if (animal.especie === EspecieAnimal.Gato && !hogar.acepta_gatos) {
      return `El hogar temporal ${hogar.id} no acepta gatos.`;
    }
    return null;
  }
}

export class CuarentenaHogarStrategy implements ElegibilidadHogarStrategy {
  readonly key = 'cuarentena';

  check(animal: AnimalParaHogar, hogar: HogarTemporalCandidato): string | null {
    if (
      animal.estado_actual === EstadoAnimal.EnCuarentena &&
      !hogar.acepta_cuarentena
    ) {
      return `El animal requiere cuarentena y el hogar temporal ${hogar.id} no está habilitado para cuarentena.`;
    }
    return null;
  }
}

export class CachorroHogarStrategy implements ElegibilidadHogarStrategy {
  readonly key = 'cachorro';

  check(animal: AnimalParaHogar, hogar: HogarTemporalCandidato): string | null {
    const esCachorro = animal.edad_estimada_meses < 4;
    if (esCachorro && !hogar.acepta_cachorros) {
      return `El animal es cachorro (${animal.edad_estimada_meses} meses) y el hogar temporal ${hogar.id} no acepta cachorros.`;
    }
    return null;
  }
}

export class PatioCerradoHogarStrategy implements ElegibilidadHogarStrategy {
  readonly key = 'patio_cerrado';

  check(animal: AnimalParaHogar, hogar: HogarTemporalCandidato): string | null {
    if (animal.requiere_patio_cerrado && !hogar.tiene_patio_cerrado) {
      return `El animal requiere patio cerrado y el hogar temporal ${hogar.id} no cuenta con patio cerrado.`;
    }
    return null;
  }
}

export interface ResultadoElegibilidadHogar {
  readonly elegible: boolean;
  readonly motivos_rechazo: string[];
}

export class ElegibilidadHogarContext extends StrategyRegistry<
  string,
  ElegibilidadHogarStrategy
> {
  evaluar(
    animal: AnimalParaHogar,
    hogar: HogarTemporalCandidato,
  ): ResultadoElegibilidadHogar {
    const motivos_rechazo: string[] = [];
    for (const strategy of this.getAll()) {
      const motivo = strategy.check(animal, hogar);
      if (motivo !== null) {
        motivos_rechazo.push(motivo);
      }
    }
    return {
      elegible: motivos_rechazo.length === 0,
      motivos_rechazo,
    };
  }

  assertElegible(
    animal: AnimalParaHogar,
    hogar: HogarTemporalCandidato,
  ): void {
    const resultado = this.evaluar(animal, hogar);
    if (!resultado.elegible) {
      throw new DomainValidationError(
        resultado.motivos_rechazo[0],
        resultado.motivos_rechazo,
      );
    }
  }

  filtrarElegibles<THogar extends HogarTemporalCandidato>(
    animal: AnimalParaHogar,
    hogares: readonly THogar[],
  ): THogar[] {
    return hogares.filter((hogar) => this.evaluar(animal, hogar).elegible);
  }
}

export function createDefaultElegibilidadHogarContext(): ElegibilidadHogarContext {
  return new ElegibilidadHogarContext([
    new EstadoActivoHogarStrategy(),
    new CupoDisponibleHogarStrategy(),
    new CompatibilidadEspecieHogarStrategy(),
    new CuarentenaHogarStrategy(),
    new CachorroHogarStrategy(),
    new PatioCerradoHogarStrategy(),
  ]);
}
