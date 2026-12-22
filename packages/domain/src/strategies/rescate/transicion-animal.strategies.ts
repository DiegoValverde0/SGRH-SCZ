import { EstadoAnimal } from '../../enums';
import {
  DomainValidationError,
  InvalidStateTransitionError,
} from '../../errors';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export const TRANSICIONES_ANIMAL: Record<EstadoAnimal, readonly EstadoAnimal[]> = {
  [EstadoAnimal.Reportado]: [EstadoAnimal.EnCuarentena],
  [EstadoAnimal.EnCuarentena]: [EstadoAnimal.EnTratamiento],
  [EstadoAnimal.EnTratamiento]: [EstadoAnimal.ListoParaAdopcion],
  [EstadoAnimal.ListoParaAdopcion]: [EstadoAnimal.EnProcesoAdopcion],
  [EstadoAnimal.EnProcesoAdopcion]: [EstadoAnimal.Adoptado],
  [EstadoAnimal.Adoptado]: [
    EstadoAnimal.CerradoExitoso,
    EstadoAnimal.EnTratamiento,
  ],
  [EstadoAnimal.CerradoExitoso]: [],
};

export function puedeTransicionarAnimal(
  actual: EstadoAnimal,
  siguiente: EstadoAnimal,
): boolean {
  return TRANSICIONES_ANIMAL[actual].includes(siguiente);
}

export function assertTransicionAnimal(
  actual: EstadoAnimal,
  siguiente: EstadoAnimal,
): void {
  if (!puedeTransicionarAnimal(actual, siguiente)) {
    throw new InvalidStateTransitionError(
      actual,
      siguiente,
      `Transición de AnimalRescatado no permitida: ${actual} -> ${siguiente}.`,
    );
  }
}

export interface AnimalTransitionContextData {
  readonly estado_actual: EstadoAnimal;
  readonly tiene_ficha_identificacion?: boolean;
  readonly tiene_evaluacion_conductual?: boolean;
  readonly tiene_alta_medica_vigente?: boolean;
  readonly solicitudes_aprobadas_count?: number;
  readonly tiene_contrato_firmado?: boolean;
  readonly hitos_cumplidos_count?: number;
  readonly alertas_abiertas_count?: number;
  readonly tiene_revocatoria_ejecutada?: boolean;
}

export interface AnimalTransitionGuardStrategy
  extends NamedStrategy<EstadoAnimal> {
  validate(ctx: AnimalTransitionContextData): void;
}

export class EnCuarentenaGuardStrategy implements AnimalTransitionGuardStrategy {
  readonly key = EstadoAnimal.EnCuarentena;

  validate(ctx: AnimalTransitionContextData): void {
    if (ctx.estado_actual !== EstadoAnimal.Reportado) {
      throw new DomainValidationError(
        `Solo un animal en estado ${EstadoAnimal.Reportado} puede ingresar a ${EstadoAnimal.EnCuarentena}.`,
      );
    }
  }
}

export class EnTratamientoGuardStrategy
  implements AnimalTransitionGuardStrategy
{
  readonly key = EstadoAnimal.EnTratamiento;

  validate(ctx: AnimalTransitionContextData): void {
    if (ctx.estado_actual === EstadoAnimal.EnCuarentena) {
      const errores: string[] = [];
      if (ctx.tiene_ficha_identificacion !== true) {
        errores.push(
          'Se requiere ficha de identificación completa para pasar de EnCuarentena a EnTratamiento (RF-02).',
        );
      }
      if (ctx.tiene_evaluacion_conductual !== true) {
        errores.push(
          'Se requiere evaluación conductual registrada para pasar de EnCuarentena a EnTratamiento (RF-02).',
        );
      }
      if (errores.length > 0) {
        throw new DomainValidationError(errores[0], errores);
      }
      return;
    }

    if (ctx.estado_actual === EstadoAnimal.Adoptado) {
      if (ctx.tiene_revocatoria_ejecutada !== true) {
        throw new DomainValidationError(
          'El retorno de un animal Adoptado a EnTratamiento exige un expediente de revocatoria ejecutado (RF-15).',
        );
      }
      return;
    }

    throw new DomainValidationError(
      `No existen guardas válidas para pasar de ${ctx.estado_actual} a ${EstadoAnimal.EnTratamiento}.`,
    );
  }
}

export class ListoParaAdopcionGuardStrategy
  implements AnimalTransitionGuardStrategy
{
  readonly key = EstadoAnimal.ListoParaAdopcion;

  validate(ctx: AnimalTransitionContextData): void {
    if (ctx.tiene_alta_medica_vigente !== true) {
      throw new DomainValidationError(
        'No es posible pasar a ListoParaAdopcion sin un AltaMedicaAdopcion vigente (RN-01).',
      );
    }
  }
}

export class EnProcesoAdopcionGuardStrategy
  implements AnimalTransitionGuardStrategy
{
  readonly key = EstadoAnimal.EnProcesoAdopcion;

  validate(ctx: AnimalTransitionContextData): void {
    if (ctx.solicitudes_aprobadas_count !== 1) {
      throw new DomainValidationError(
        `El animal solo puede pasar a EnProcesoAdopcion con exactamente 1 solicitud aprobada (RN-04; actual: ${ctx.solicitudes_aprobadas_count ?? 0}).`,
      );
    }
  }
}

export class AdoptadoGuardStrategy implements AnimalTransitionGuardStrategy {
  readonly key = EstadoAnimal.Adoptado;

  validate(ctx: AnimalTransitionContextData): void {
    if (ctx.tiene_contrato_firmado !== true) {
      throw new DomainValidationError(
        'No es posible marcar el animal como Adoptado sin un contrato de adopción firmado.',
      );
    }
  }
}

export class CerradoExitosoGuardStrategy
  implements AnimalTransitionGuardStrategy
{
  readonly key = EstadoAnimal.CerradoExitoso;

  validate(ctx: AnimalTransitionContextData): void {
    const errores: string[] = [];
    const hitosCumplidos = ctx.hitos_cumplidos_count ?? 0;

    if (hitosCumplidos < 3) {
      errores.push(
        `Para cerrar exitosamente la adopción se requieren al menos 3 hitos de seguimiento cumplidos (actual: ${hitosCumplidos}).`,
      );
    }
    if (ctx.alertas_abiertas_count !== 0) {
      errores.push(
        `Para cerrar exitosamente la adopción no deben existir alertas de bienestar abiertas (actual: ${ctx.alertas_abiertas_count ?? 'desconocido'}).`,
      );
    }

    if (errores.length > 0) {
      throw new DomainValidationError(errores[0], errores);
    }
  }
}

export class AnimalTransitionContext extends StrategyRegistry<
  EstadoAnimal,
  AnimalTransitionGuardStrategy
> {
  assertTransition(
    siguiente: EstadoAnimal,
    ctx: AnimalTransitionContextData,
  ): void {
    assertTransicionAnimal(ctx.estado_actual, siguiente);
    this.resolve(siguiente).validate(ctx);
  }
}

export function createDefaultAnimalTransitionContext(): AnimalTransitionContext {
  return new AnimalTransitionContext([
    new EnCuarentenaGuardStrategy(),
    new EnTratamientoGuardStrategy(),
    new ListoParaAdopcionGuardStrategy(),
    new EnProcesoAdopcionGuardStrategy(),
    new AdoptadoGuardStrategy(),
    new CerradoExitosoGuardStrategy(),
  ]);
}
