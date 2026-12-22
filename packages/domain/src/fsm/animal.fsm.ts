import { EstadoAnimal } from '../enums';
import {
  AnimalTransitionContext,
  AnimalTransitionContextData,
  TRANSICIONES_ANIMAL,
  assertTransicionAnimal,
  createDefaultAnimalTransitionContext,
  puedeTransicionarAnimal,
} from '../strategies/rescate/transicion-animal.strategies';

export {
  TRANSICIONES_ANIMAL,
  puedeTransicionarAnimal,
  assertTransicionAnimal,
};

const defaultAnimalTransitionContext = createDefaultAnimalTransitionContext();

export function assertTransicionAnimalConGuardas(
  siguiente: EstadoAnimal,
  ctx: AnimalTransitionContextData,
  transitionContext: AnimalTransitionContext = defaultAnimalTransitionContext,
): void {
  transitionContext.assertTransition(siguiente, ctx);
}
