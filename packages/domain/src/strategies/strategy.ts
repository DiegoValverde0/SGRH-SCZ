import { DomainValidationError } from '../errors';

export interface NamedStrategy<TKey extends string> {
  readonly key: TKey;
}

/**
 * Registro genérico de estrategias basado en Map.
 * Permite resolver estrategias por clave y registrar nuevas implementaciones en
 * tiempo de ejecución cumpliendo el Principio Abierto/Cerrado (OCP).
 */
export class StrategyRegistry<
  TKey extends string,
  TStrategy extends NamedStrategy<TKey>,
> {
  private readonly strategies = new Map<TKey, TStrategy>();

  constructor(strategies: readonly TStrategy[] = []) {
    for (const strategy of strategies) {
      this.register(strategy);
    }
  }

  register(strategy: TStrategy): this {
    this.strategies.set(strategy.key, strategy);
    return this;
  }

  resolve(key: TKey): TStrategy {
    const strategy = this.strategies.get(key);
    if (!strategy) {
      const disponibles = this.listKeys().join(', ') || 'ninguna';
      throw new DomainValidationError(
        `No existe una estrategia registrada para la clave "${key}". Estrategias disponibles: ${disponibles}.`,
      );
    }
    return strategy;
  }

  has(key: string): key is TKey {
    return this.strategies.has(key as TKey);
  }

  listKeys(): TKey[] {
    return Array.from(this.strategies.keys());
  }

  getAll(): TStrategy[] {
    return Array.from(this.strategies.values());
  }
}
