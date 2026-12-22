import { StrategyRegistry, type NamedStrategy } from '@sgrh/domain';

export interface BadgeStyle {
  readonly label: string;
  readonly className: string;
}

interface StatusBadgeStrategy extends NamedStrategy<string> {
  readonly style: BadgeStyle;
}

function makeBadge(key: string, label: string, className: string): StatusBadgeStrategy {
  return { key, style: { label, className } };
}

export const statusBadgeRegistry = new StrategyRegistry<string, StatusBadgeStrategy>([
  // EstadoAnimal
  makeBadge('Reportado', 'Reportado', 'bg-slate-100 text-slate-700 border-slate-200'),
  makeBadge('EnCuarentena', 'En Cuarentena', 'bg-amber-50 text-amber-800 border-amber-200'),
  makeBadge('EnTratamiento', 'En Tratamiento', 'bg-sky-50 text-sky-800 border-sky-200'),
  makeBadge('ListoParaAdopcion', 'Listo p/ Adopción', 'bg-teal-50 text-teal-800 border-teal-200'),
  makeBadge('EnProcesoAdopcion', 'En Adopción', 'bg-indigo-50 text-indigo-800 border-indigo-200'),
  makeBadge('Adoptado', 'Adoptado', 'bg-emerald-50 text-emerald-800 border-emerald-200'),
  makeBadge('CerradoExitoso', 'Cerrado Exitoso', 'bg-emerald-100 text-emerald-900 border-emerald-300'),

  // EstadoSolicitudAdopcion
  makeBadge('Recibida', 'Recibida', 'bg-slate-100 text-slate-700 border-slate-200'),
  makeBadge('EnEvaluacionCuestionario', 'En Evaluación', 'bg-sky-50 text-sky-800 border-sky-200'),
  makeBadge('VisitaProgramada', 'Visita Programada', 'bg-indigo-50 text-indigo-800 border-indigo-200'),
  makeBadge('Aprobada', 'Aprobada', 'bg-teal-50 text-teal-800 border-teal-200'),
  makeBadge('ContratoFirmado', 'Contrato Firmado', 'bg-emerald-50 text-emerald-800 border-emerald-200'),
  makeBadge('Rechazada', 'Rechazada', 'bg-red-50 text-red-700 border-red-200'),
  makeBadge('CanceladaPorAdopcion', 'Cancelada (RN-04)', 'bg-slate-100 text-slate-600 border-slate-200'),
  makeBadge('Retirada', 'Retirada', 'bg-slate-100 text-slate-600 border-slate-200'),

  // UrgenciaRescate & SeveridadAlerta
  makeBadge('Baja', 'Baja', 'bg-slate-100 text-slate-700 border-slate-200'),
  makeBadge('Media', 'Media', 'bg-amber-50 text-amber-800 border-amber-200'),
  makeBadge('Alta', 'Alta', 'bg-orange-50 text-orange-800 border-orange-200'),
  makeBadge('Critica', 'Crítica', 'bg-red-50 text-red-700 border-red-200'),

  // EstadoHabilitacionHogar / Asignacion / Relevo
  makeBadge('Activo', 'Activo', 'bg-teal-50 text-teal-800 border-teal-200'),
  makeBadge('Pausado', 'Pausado', 'bg-amber-50 text-amber-800 border-amber-200'),
  makeBadge('Suspendido', 'Suspendido', 'bg-red-50 text-red-700 border-red-200'),
  makeBadge('Activa', 'Activa', 'bg-teal-50 text-teal-800 border-teal-200'),
  makeBadge('Finalizada', 'Finalizada', 'bg-slate-100 text-slate-700 border-slate-200'),
  makeBadge('Relevada', 'Relevada', 'bg-indigo-50 text-indigo-800 border-indigo-200'),
  makeBadge('Pendiente', 'Pendiente', 'bg-amber-50 text-amber-800 border-amber-200'),
  makeBadge('EnBusqueda', 'En Búsqueda', 'bg-sky-50 text-sky-800 border-sky-200'),
  makeBadge('Reasignado', 'Reasignado', 'bg-emerald-50 text-emerald-800 border-emerald-200'),
  makeBadge('Cancelado', 'Cancelado', 'bg-slate-100 text-slate-600 border-slate-200'),

  // Hitos / Alertas / Contratos
  makeBadge('Cumplido', 'Cumplido', 'bg-emerald-50 text-emerald-800 border-emerald-200'),
  makeBadge('Atrasado', 'Atrasado', 'bg-red-50 text-red-700 border-red-200'),
  makeBadge('Incumplido', 'Incumplido', 'bg-red-100 text-red-800 border-red-300'),
  makeBadge('Abierta', 'Abierta', 'bg-red-50 text-red-700 border-red-200'),
  makeBadge('EnInvestigacion', 'En Investigación', 'bg-amber-50 text-amber-800 border-amber-200'),
  makeBadge('Resuelta', 'Resuelta', 'bg-emerald-50 text-emerald-800 border-emerald-200'),
  makeBadge('EscaladaRevocatoria', 'Escalada', 'bg-red-100 text-red-800 border-red-300'),
  makeBadge('Vigente', 'Vigente', 'bg-teal-50 text-teal-800 border-teal-200'),
  makeBadge('FinalizadoExitoso', 'Finalizado Exitoso', 'bg-emerald-50 text-emerald-800 border-emerald-200'),
  makeBadge('Revocado', 'Revocado', 'bg-red-100 text-red-800 border-red-300'),

  // EstadoProcedimientoEsterilizacion
  makeBadge('Realizada', 'Realizada', 'bg-emerald-50 text-emerald-800 border-emerald-200'),
  makeBadge('ExentoPorEdad', 'Exento por Edad', 'bg-amber-50 text-amber-800 border-amber-200'),
  makeBadge('ExentoPorSalud', 'Exento por Salud', 'bg-amber-100 text-amber-900 border-amber-300'),

  // EstadoExpedienteRevocatoria
  makeBadge('Abierto', 'Abierto', 'bg-red-50 text-red-700 border-red-200'),
  makeBadge('EnEjecucion', 'En Ejecución', 'bg-amber-50 text-amber-800 border-amber-200'),
  makeBadge('Ejecutada', 'Ejecutada', 'bg-slate-100 text-slate-700 border-slate-300'),
]);

export function resolveBadgeStyle(status: string): BadgeStyle {
  if (statusBadgeRegistry.has(status)) {
    return statusBadgeRegistry.resolve(status).style;
  }
  return {
    label: status,
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}
