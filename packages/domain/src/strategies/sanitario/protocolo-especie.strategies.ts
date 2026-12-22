import { EspecieAnimal, TipoRequisitoSanitario } from '../../enums';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export interface RequisitoProtocoloItem {
  readonly id: string;
  readonly especie: EspecieAnimal;
  readonly nombre_requisito: string;
  readonly tipo_requisito: TipoRequisitoSanitario;
  readonly edad_minima_meses: number;
  readonly es_obligatorio_adopcion: boolean;
  readonly orden_secuencia: number;
}

export interface ProtocoloEspecieStrategy extends NamedStrategy<EspecieAnimal> {
  filtrarRequisitosAplicables(
    requisitos: readonly RequisitoProtocoloItem[],
    edadEstimadaMeses: number,
  ): RequisitoProtocoloItem[];
  obtenerObligatoriosNoQuirurgicos(
    requisitos: readonly RequisitoProtocoloItem[],
    edadEstimadaMeses: number,
  ): RequisitoProtocoloItem[];
}

abstract class BaseProtocoloEspecieStrategy
  implements ProtocoloEspecieStrategy
{
  abstract readonly key: EspecieAnimal;

  filtrarRequisitosAplicables(
    requisitos: readonly RequisitoProtocoloItem[],
    edadEstimadaMeses: number,
  ): RequisitoProtocoloItem[] {
    return requisitos
      .filter(
        (item) =>
          item.especie === this.key &&
          item.edad_minima_meses <= edadEstimadaMeses,
      )
      .sort((a, b) => a.orden_secuencia - b.orden_secuencia);
  }

  /**
   * Excluye el tipo Esterilizacion porque su cumplimiento se valida mediante
   * la tabla/regla dedicada RegistroEsterilizacion (RN-01 / RF-08).
   */
  obtenerObligatoriosNoQuirurgicos(
    requisitos: readonly RequisitoProtocoloItem[],
    edadEstimadaMeses: number,
  ): RequisitoProtocoloItem[] {
    return this.filtrarRequisitosAplicables(
      requisitos,
      edadEstimadaMeses,
    ).filter(
      (item) =>
        item.es_obligatorio_adopcion &&
        item.tipo_requisito !== TipoRequisitoSanitario.Esterilizacion,
    );
  }
}

export class ProtocoloPerroStrategy extends BaseProtocoloEspecieStrategy {
  readonly key = EspecieAnimal.Perro;
}

export class ProtocoloGatoStrategy extends BaseProtocoloEspecieStrategy {
  readonly key = EspecieAnimal.Gato;
}

export class ProtocoloEspecieContext extends StrategyRegistry<
  EspecieAnimal,
  ProtocoloEspecieStrategy
> {
  filtrarRequisitosAplicables(
    especie: EspecieAnimal,
    requisitos: readonly RequisitoProtocoloItem[],
    edadEstimadaMeses: number,
  ): RequisitoProtocoloItem[] {
    return this.resolve(especie).filtrarRequisitosAplicables(
      requisitos,
      edadEstimadaMeses,
    );
  }

  obtenerObligatoriosNoQuirurgicos(
    especie: EspecieAnimal,
    requisitos: readonly RequisitoProtocoloItem[],
    edadEstimadaMeses: number,
  ): RequisitoProtocoloItem[] {
    return this.resolve(especie).obtenerObligatoriosNoQuirurgicos(
      requisitos,
      edadEstimadaMeses,
    );
  }
}

export function createDefaultProtocoloEspecieContext(): ProtocoloEspecieContext {
  return new ProtocoloEspecieContext([
    new ProtocoloPerroStrategy(),
    new ProtocoloGatoStrategy(),
  ]);
}
