import { Global, Module, type Provider } from '@nestjs/common';
import {
  createDefaultAlertaBienestarContext,
  createDefaultAnimalTransitionContext,
  createDefaultCalendarioHitosContext,
  createDefaultElegibilidadHogarContext,
  createDefaultEsterilizacionPolicyContext,
  createDefaultPerfilEvaluacionContext,
  createDefaultPrioridadRescateContext,
  createDefaultProtocoloEspecieContext,
  createDefaultRankingHogarContext,
  createDefaultRbacContext,
} from '@sgrh/domain';
import {
  ALERTA_BIENESTAR_CONTEXT,
  ANIMAL_TRANSITION_CONTEXT,
  CALENDARIO_HITOS_CONTEXT,
  ELEGIBILIDAD_HOGAR_CONTEXT,
  ESTERILIZACION_POLICY_CONTEXT,
  PERFIL_EVALUACION_CONTEXT,
  PRIORIDAD_RESCATE_CONTEXT,
  PROTOCOLO_ESPECIE_CONTEXT,
  RANKING_HOGAR_CONTEXT,
  RBAC_CONTEXT,
} from './strategy-tokens';

const STRATEGY_PROVIDERS: Provider[] = [
  {
    provide: RBAC_CONTEXT,
    useFactory: () => createDefaultRbacContext(),
  },
  {
    provide: PRIORIDAD_RESCATE_CONTEXT,
    useFactory: () => createDefaultPrioridadRescateContext(),
  },
  {
    provide: ANIMAL_TRANSITION_CONTEXT,
    useFactory: () => createDefaultAnimalTransitionContext(),
  },
  {
    provide: ELEGIBILIDAD_HOGAR_CONTEXT,
    useFactory: () => createDefaultElegibilidadHogarContext(),
  },
  {
    provide: RANKING_HOGAR_CONTEXT,
    useFactory: () => createDefaultRankingHogarContext(),
  },
  {
    provide: ESTERILIZACION_POLICY_CONTEXT,
    useFactory: () => createDefaultEsterilizacionPolicyContext(),
  },
  {
    provide: PROTOCOLO_ESPECIE_CONTEXT,
    useFactory: () => createDefaultProtocoloEspecieContext(),
  },
  {
    provide: PERFIL_EVALUACION_CONTEXT,
    useFactory: () => createDefaultPerfilEvaluacionContext(),
  },
  {
    provide: ALERTA_BIENESTAR_CONTEXT,
    useFactory: () => createDefaultAlertaBienestarContext(),
  },
  {
    provide: CALENDARIO_HITOS_CONTEXT,
    useFactory: () => createDefaultCalendarioHitosContext(),
  },
];

@Global()
@Module({
  providers: STRATEGY_PROVIDERS,
  exports: [
    RBAC_CONTEXT,
    PRIORIDAD_RESCATE_CONTEXT,
    ANIMAL_TRANSITION_CONTEXT,
    ELEGIBILIDAD_HOGAR_CONTEXT,
    RANKING_HOGAR_CONTEXT,
    ESTERILIZACION_POLICY_CONTEXT,
    PROTOCOLO_ESPECIE_CONTEXT,
    PERFIL_EVALUACION_CONTEXT,
    ALERTA_BIENESTAR_CONTEXT,
    CALENDARIO_HITOS_CONTEXT,
  ],
})
export class StrategiesModule {}
