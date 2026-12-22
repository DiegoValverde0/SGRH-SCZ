import { EstadoSolicitudAdopcion, TipoVivienda } from '../../enums';
import { DomainValidationError } from '../../errors';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export const UMBRAL_IDONEIDAD_MINIMO = 70;

export const PerfilEvaluacionAdopcion = {
  Estandar: 'Estandar',
  AltaEnergia: 'AltaEnergia',
} as const;
export type PerfilEvaluacionAdopcion =
  (typeof PerfilEvaluacionAdopcion)[keyof typeof PerfilEvaluacionAdopcion];

export interface ConductaAnimalCompatibilidad {
  readonly requiere_patio_cerrado: boolean;
  readonly apto_con_ninos: boolean;
  readonly apto_con_perros?: boolean;
  readonly apto_con_gatos?: boolean;
  readonly nivel_energia?: number;
}

export interface CuestionarioCompatibilidadInput {
  readonly tipo_vivienda: TipoVivienda;
  readonly es_vivienda_propia: boolean;
  readonly autorizacion_arrendador: boolean;
  readonly tiene_cerramiento: boolean;
  readonly hay_ninos_menores: boolean;
  readonly horas_solo_al_dia: number;
  readonly presupuesto_mensual_estimado: number;
  readonly otras_mascotas_detalle?: string | null;
}

export interface EvaluacionAdopcionInput {
  readonly conducta: ConductaAnimalCompatibilidad;
  readonly cuestionario: CuestionarioCompatibilidadInput;
}

export interface DesgloseCriterioScoring {
  readonly clave: string;
  readonly puntaje: number;
  readonly pesoMaximo: number;
  readonly detalle: string;
}

export interface ResultadoCompatibilidadAdopcion {
  readonly puntaje_idoneidad: number;
  readonly compatible: boolean;
  readonly estado_solicitud:
    | typeof EstadoSolicitudAdopcion.EnEvaluacionCuestionario
    | typeof EstadoSolicitudAdopcion.Rechazada;
  readonly motivo_rechazo: string | null;
  readonly incompatibilidades: readonly string[];
  readonly desglose_puntaje?: readonly DesgloseCriterioScoring[];
}

export interface CriterioScoringStrategy extends NamedStrategy<string> {
  readonly pesoMaximo: number;
  calcular(input: EvaluacionAdopcionInput): DesgloseCriterioScoring;
}

function escalarPuntaje(
  puntajeBase: number,
  maxBase: number,
  pesoMaximo: number,
): number {
  if (pesoMaximo === maxBase) {
    return puntajeBase;
  }
  return Math.round((puntajeBase / maxBase) * pesoMaximo);
}

export class ViviendaEstabilidadScoringStrategy
  implements CriterioScoringStrategy
{
  readonly key = 'vivienda_estabilidad';
  readonly pesoMaximo: number;

  constructor(pesoMaximo = 25) {
    this.pesoMaximo = pesoMaximo;
  }

  calcular(input: EvaluacionAdopcionInput): DesgloseCriterioScoring {
    const { cuestionario } = input;
    let base = 0;
    let detalle = 'Vivienda no propia sin autorización del arrendador.';

    if (cuestionario.es_vivienda_propia) {
      if (
        cuestionario.tipo_vivienda === TipoVivienda.Casa ||
        cuestionario.tipo_vivienda === TipoVivienda.Quinta
      ) {
        base = 25;
        detalle = `Vivienda propia tipo ${cuestionario.tipo_vivienda}.`;
      } else if (cuestionario.tipo_vivienda === TipoVivienda.Departamento) {
        base = 24;
        detalle = 'Vivienda propia tipo Departamento.';
      } else {
        base = 22;
        detalle = `Vivienda propia tipo ${cuestionario.tipo_vivienda}.`;
      }
    } else if (cuestionario.autorizacion_arrendador) {
      if (
        cuestionario.tipo_vivienda === TipoVivienda.Casa ||
        cuestionario.tipo_vivienda === TipoVivienda.Quinta
      ) {
        base = 18;
        detalle = `Vivienda alquilada con autorización (${cuestionario.tipo_vivienda}).`;
      } else {
        base = 17;
        detalle = `Vivienda alquilada con autorización (${cuestionario.tipo_vivienda}).`;
      }
    }

    return {
      clave: this.key,
      puntaje: escalarPuntaje(base, 25, this.pesoMaximo),
      pesoMaximo: this.pesoMaximo,
      detalle,
    };
  }
}

export class CerramientoScoringStrategy implements CriterioScoringStrategy {
  readonly key = 'cerramiento';
  readonly pesoMaximo: number;

  constructor(pesoMaximo = 20) {
    this.pesoMaximo = pesoMaximo;
  }

  calcular(input: EvaluacionAdopcionInput): DesgloseCriterioScoring {
    const tiene = input.cuestionario.tiene_cerramiento;
    return {
      clave: this.key,
      puntaje: tiene ? this.pesoMaximo : 0,
      pesoMaximo: this.pesoMaximo,
      detalle: tiene
        ? 'La vivienda cuenta con cerramiento perimetral.'
        : 'La vivienda no cuenta con cerramiento perimetral.',
    };
  }
}

export class DisponibilidadTiempoScoringStrategy
  implements CriterioScoringStrategy
{
  readonly key = 'disponibilidad_tiempo';
  readonly pesoMaximo: number;

  constructor(pesoMaximo = 25) {
    this.pesoMaximo = pesoMaximo;
  }

  calcular(input: EvaluacionAdopcionInput): DesgloseCriterioScoring {
    const horas = input.cuestionario.horas_solo_al_dia;
    let base = 0;
    if (horas <= 4) base = 25;
    else if (horas <= 6) base = 20;
    else if (horas <= 8) base = 14;
    else if (horas <= 10) base = 7;

    return {
      clave: this.key,
      puntaje: escalarPuntaje(base, 25, this.pesoMaximo),
      pesoMaximo: this.pesoMaximo,
      detalle: `El animal permanecería ${horas} h/día solo.`,
    };
  }
}

export class PresupuestoMensualScoringStrategy
  implements CriterioScoringStrategy
{
  readonly key = 'presupuesto_mensual';
  readonly pesoMaximo: number;

  constructor(pesoMaximo = 20) {
    this.pesoMaximo = pesoMaximo;
  }

  calcular(input: EvaluacionAdopcionInput): DesgloseCriterioScoring {
    const presupuesto = input.cuestionario.presupuesto_mensual_estimado;
    let base = 0;
    if (presupuesto >= 500) base = 20;
    else if (presupuesto >= 300) base = 15;
    else if (presupuesto >= 150) base = 8;

    return {
      clave: this.key,
      puntaje: escalarPuntaje(base, 20, this.pesoMaximo),
      pesoMaximo: this.pesoMaximo,
      detalle: `Presupuesto mensual estimado: Bs ${presupuesto}.`,
    };
  }
}

export class ConvivenciaScoringStrategy implements CriterioScoringStrategy {
  readonly key = 'convivencia';
  readonly pesoMaximo: number;

  constructor(pesoMaximo = 10) {
    this.pesoMaximo = pesoMaximo;
  }

  calcular(input: EvaluacionAdopcionInput): DesgloseCriterioScoring {
    const { conducta, cuestionario } = input;
    const puntosNinos =
      !cuestionario.hay_ninos_menores || conducta.apto_con_ninos ? 5 : 0;

    const detalleMascotas = (cuestionario.otras_mascotas_detalle ?? '')
      .trim()
      .toLowerCase();
    const sinOtrasMascotas =
      detalleMascotas.length === 0 ||
      detalleMascotas === 'ninguna' ||
      detalleMascotas === 'ninguno' ||
      detalleMascotas === 'no';

    let puntosOtrasMascotas = 5;
    if (!sinOtrasMascotas) {
      const mencionaPerro = detalleMascotas.includes('perro');
      const mencionaGato = detalleMascotas.includes('gato');

      if (
        (mencionaPerro && conducta.apto_con_perros === false) ||
        (mencionaGato && conducta.apto_con_gatos === false)
      ) {
        puntosOtrasMascotas = 0;
      } else if (
        conducta.apto_con_perros === false ||
        conducta.apto_con_gatos === false
      ) {
        puntosOtrasMascotas = 2;
      }
    }

    const base = puntosNinos + puntosOtrasMascotas;
    return {
      clave: this.key,
      puntaje: escalarPuntaje(base, 10, this.pesoMaximo),
      pesoMaximo: this.pesoMaximo,
      detalle: `Niños: ${puntosNinos}/5, otras mascotas: ${puntosOtrasMascotas}/5.`,
    };
  }
}

export interface ReglaIncompatibilidadStrategy extends NamedStrategy<string> {
  evaluar(input: EvaluacionAdopcionInput): string | null;
}

export class CerramientoObligatorioStrategy
  implements ReglaIncompatibilidadStrategy
{
  readonly key = 'cerramiento_obligatorio';

  evaluar(input: EvaluacionAdopcionInput): string | null {
    if (
      input.conducta.requiere_patio_cerrado &&
      !input.cuestionario.tiene_cerramiento
    ) {
      return 'Incompatibilidad de cerramiento perimetral: el animal requiere patio cerrado y la vivienda declarada no cuenta con cerramiento.';
    }
    return null;
  }
}

export class AptoConNinosStrategy implements ReglaIncompatibilidadStrategy {
  readonly key = 'apto_con_ninos';

  evaluar(input: EvaluacionAdopcionInput): string | null {
    if (!input.conducta.apto_con_ninos && input.cuestionario.hay_ninos_menores) {
      return 'Incompatibilidad de convivencia con menores de edad: el animal no es apto para hogares con niños menores.';
    }
    return null;
  }
}

export class EvaluacionAdopcionContext {
  readonly criterios: readonly CriterioScoringStrategy[];
  readonly reglasDuras: readonly ReglaIncompatibilidadStrategy[];
  readonly umbralMinimo: number;

  constructor(options: {
    readonly criterios: readonly CriterioScoringStrategy[];
    readonly reglasDuras: readonly ReglaIncompatibilidadStrategy[];
    readonly umbralMinimo?: number;
  }) {
    this.criterios = Object.freeze([...options.criterios]);
    this.reglasDuras = Object.freeze([...options.reglasDuras]);
    this.umbralMinimo = options.umbralMinimo ?? UMBRAL_IDONEIDAD_MINIMO;
  }

  evaluar(input: EvaluacionAdopcionInput): ResultadoCompatibilidadAdopcion {
    const { cuestionario } = input;

    if (
      !Number.isFinite(cuestionario.horas_solo_al_dia) ||
      cuestionario.horas_solo_al_dia < 0 ||
      cuestionario.horas_solo_al_dia > 24
    ) {
      throw new DomainValidationError(
        'horas_solo_al_dia debe encontrarse entre 0 y 24.',
      );
    }
    if (
      !Number.isFinite(cuestionario.presupuesto_mensual_estimado) ||
      cuestionario.presupuesto_mensual_estimado < 0
    ) {
      throw new DomainValidationError(
        'presupuesto_mensual_estimado debe ser un valor numérico mayor o igual a 0.',
      );
    }

    const desglose_puntaje = this.criterios.map((criterio) =>
      criterio.calcular(input),
    );
    const totalPuntaje = desglose_puntaje.reduce(
      (acumulado, item) => acumulado + item.puntaje,
      0,
    );
    const puntaje_idoneidad = Math.max(0, Math.min(100, totalPuntaje));

    const incompatibilidades: string[] = [];
    for (const regla of this.reglasDuras) {
      const motivo = regla.evaluar(input);
      if (motivo !== null) {
        incompatibilidades.push(motivo);
      }
    }

    const esCompatible =
      incompatibilidades.length === 0 &&
      puntaje_idoneidad >= this.umbralMinimo;

    if (!esCompatible) {
      const razones: string[] = [...incompatibilidades];
      if (puntaje_idoneidad < this.umbralMinimo) {
        razones.push(
          `Puntaje de idoneidad insuficiente (${puntaje_idoneidad}/100; mínimo requerido: ${this.umbralMinimo}).`,
        );
      }

      return {
        puntaje_idoneidad,
        compatible: false,
        estado_solicitud: EstadoSolicitudAdopcion.Rechazada,
        motivo_rechazo: razones.join(' '),
        incompatibilidades,
        desglose_puntaje,
      };
    }

    return {
      puntaje_idoneidad,
      compatible: true,
      estado_solicitud: EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
      motivo_rechazo: null,
      incompatibilidades: [],
      desglose_puntaje,
    };
  }
}

export interface EvaluacionAdopcionProfileStrategy
  extends NamedStrategy<PerfilEvaluacionAdopcion> {
  readonly contexto: EvaluacionAdopcionContext;
  evaluar(input: EvaluacionAdopcionInput): ResultadoCompatibilidadAdopcion;
}

export class PerfilEstandarAdopcionStrategy
  implements EvaluacionAdopcionProfileStrategy
{
  readonly key = PerfilEvaluacionAdopcion.Estandar;
  readonly contexto = new EvaluacionAdopcionContext({
    criterios: [
      new ViviendaEstabilidadScoringStrategy(25),
      new CerramientoScoringStrategy(20),
      new DisponibilidadTiempoScoringStrategy(25),
      new PresupuestoMensualScoringStrategy(20),
      new ConvivenciaScoringStrategy(10),
    ],
    reglasDuras: [
      new CerramientoObligatorioStrategy(),
      new AptoConNinosStrategy(),
    ],
    umbralMinimo: UMBRAL_IDONEIDAD_MINIMO,
  });

  evaluar(input: EvaluacionAdopcionInput): ResultadoCompatibilidadAdopcion {
    return this.contexto.evaluar(input);
  }
}

export class PerfilAltaEnergiaAdopcionStrategy
  implements EvaluacionAdopcionProfileStrategy
{
  readonly key = PerfilEvaluacionAdopcion.AltaEnergia;
  readonly contexto = new EvaluacionAdopcionContext({
    criterios: [
      new ViviendaEstabilidadScoringStrategy(20),
      new CerramientoScoringStrategy(25),
      new DisponibilidadTiempoScoringStrategy(30),
      new PresupuestoMensualScoringStrategy(15),
      new ConvivenciaScoringStrategy(10),
    ],
    reglasDuras: [
      new CerramientoObligatorioStrategy(),
      new AptoConNinosStrategy(),
    ],
    umbralMinimo: 75,
  });

  evaluar(input: EvaluacionAdopcionInput): ResultadoCompatibilidadAdopcion {
    return this.contexto.evaluar(input);
  }
}

export class PerfilEvaluacionAdopcionContext extends StrategyRegistry<
  PerfilEvaluacionAdopcion,
  EvaluacionAdopcionProfileStrategy
> {
  evaluar(
    perfil: PerfilEvaluacionAdopcion,
    input: EvaluacionAdopcionInput,
  ): ResultadoCompatibilidadAdopcion {
    return this.resolve(perfil).evaluar(input);
  }
}

export function createDefaultPerfilEvaluacionContext(): PerfilEvaluacionAdopcionContext {
  return new PerfilEvaluacionAdopcionContext([
    new PerfilEstandarAdopcionStrategy(),
    new PerfilAltaEnergiaAdopcionStrategy(),
  ]);
}
