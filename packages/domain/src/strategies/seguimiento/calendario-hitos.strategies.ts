import { TipoVerificacionSeguimiento } from '../../enums';
import { DomainValidationError } from '../../errors';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export const TipoCalendarioHitos = {
  Estandar30_90_180: 'Estandar30_90_180',
  IntensivoCachorro: 'IntensivoCachorro',
} as const;
export type TipoCalendarioHitos =
  (typeof TipoCalendarioHitos)[keyof typeof TipoCalendarioHitos];

export interface HitoProgramado {
  readonly numero_hito: 1 | 2 | 3;
  readonly tipo_verificacion: TipoVerificacionSeguimiento;
  readonly fecha_programada: string;
  readonly fecha_limite_tolerancia: string;
}

export interface CalendarioHitosStrategy
  extends NamedStrategy<TipoCalendarioHitos> {
  generarHitos(fechaEntregaIso: string): HitoProgramado[];
}

interface DefinicionHito {
  readonly numero_hito: 1 | 2 | 3;
  readonly dias_desde_entrega: number;
  readonly dias_tolerancia: number;
  readonly tipo_verificacion: TipoVerificacionSeguimiento;
}

function parsearFechaEntrega(fechaEntregaIso: string): Date {
  if (fechaEntregaIso.trim().length === 0) {
    throw new DomainValidationError(
      'fechaEntregaIso es obligatoria para generar el calendario de hitos.',
    );
  }
  const fecha = new Date(fechaEntregaIso);
  if (Number.isNaN(fecha.getTime())) {
    throw new DomainValidationError(
      `fechaEntregaIso inválida: "${fechaEntregaIso}".`,
    );
  }
  return fecha;
}

function sumarDiasUtc(fechaBase: Date, dias: number): string {
  const resultado = new Date(fechaBase.getTime());
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

function construirHitos(
  fechaEntregaIso: string,
  definiciones: readonly DefinicionHito[],
): HitoProgramado[] {
  const fechaBase = parsearFechaEntrega(fechaEntregaIso);
  return definiciones.map((def) => ({
    numero_hito: def.numero_hito,
    tipo_verificacion: def.tipo_verificacion,
    fecha_programada: sumarDiasUtc(fechaBase, def.dias_desde_entrega),
    fecha_limite_tolerancia: sumarDiasUtc(
      fechaBase,
      def.dias_desde_entrega + def.dias_tolerancia,
    ),
  }));
}

const HITOS_ESTANDAR: readonly DefinicionHito[] = [
  {
    numero_hito: 1,
    dias_desde_entrega: 30,
    dias_tolerancia: 7,
    tipo_verificacion: TipoVerificacionSeguimiento.VisitaPresencial,
  },
  {
    numero_hito: 2,
    dias_desde_entrega: 90,
    dias_tolerancia: 7,
    tipo_verificacion: TipoVerificacionSeguimiento.Videollamada,
  },
  {
    numero_hito: 3,
    dias_desde_entrega: 180,
    dias_tolerancia: 7,
    tipo_verificacion: TipoVerificacionSeguimiento.ReporteFotografico,
  },
];

const HITOS_INTENSIVO_CACHORRO: readonly DefinicionHito[] = [
  {
    numero_hito: 1,
    dias_desde_entrega: 15,
    dias_tolerancia: 5,
    tipo_verificacion: TipoVerificacionSeguimiento.VisitaPresencial,
  },
  {
    numero_hito: 2,
    dias_desde_entrega: 60,
    dias_tolerancia: 5,
    tipo_verificacion: TipoVerificacionSeguimiento.VisitaPresencial,
  },
  {
    numero_hito: 3,
    dias_desde_entrega: 120,
    dias_tolerancia: 5,
    tipo_verificacion: TipoVerificacionSeguimiento.Videollamada,
  },
];

export class CalendarioEstandarStrategy implements CalendarioHitosStrategy {
  readonly key = TipoCalendarioHitos.Estandar30_90_180;

  generarHitos(fechaEntregaIso: string): HitoProgramado[] {
    return construirHitos(fechaEntregaIso, HITOS_ESTANDAR);
  }
}

export class CalendarioIntensivoCachorroStrategy
  implements CalendarioHitosStrategy
{
  readonly key = TipoCalendarioHitos.IntensivoCachorro;

  generarHitos(fechaEntregaIso: string): HitoProgramado[] {
    return construirHitos(fechaEntregaIso, HITOS_INTENSIVO_CACHORRO);
  }
}

export class CalendarioHitosContext extends StrategyRegistry<
  TipoCalendarioHitos,
  CalendarioHitosStrategy
> {
  generarHitos(
    tipo: TipoCalendarioHitos,
    fechaEntregaIso: string,
  ): HitoProgramado[] {
    return this.resolve(tipo).generarHitos(fechaEntregaIso);
  }
}

export function createDefaultCalendarioHitosContext(): CalendarioHitosContext {
  return new CalendarioHitosContext([
    new CalendarioEstandarStrategy(),
    new CalendarioIntensivoCachorroStrategy(),
  ]);
}
