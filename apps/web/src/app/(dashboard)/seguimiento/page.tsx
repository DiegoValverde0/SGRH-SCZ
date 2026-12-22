'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Gavel,
  Megaphone,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import {
  CalificacionGeneralVisita,
  CausalRevocatoria,
  CondicionFisicaPostAdopcion,
  EstadoAlertaBienestar,
  EstadoAnimal,
  EstadoContratoAdopcion,
  EstadoEntornoPostAdopcion,
  EstadoExpedienteRevocatoria,
  EstadoHitoSeguimiento,
  OrigenAlertaBienestar,
  SeveridadAlerta,
  TipoVerificacionSeguimiento,
} from '@sgrh/domain';
import { ApiClientError, apiFetch, isSafeHttpUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleNavigationContext } from '@/lib/strategies/nav.strategies';
import {
  EmptyState,
  FeedbackBanner,
  LoadingState,
  Modal,
  StatusBadge,
} from '@/components/UiPrimitives';

interface ContratoResumenDTO {
  readonly id: string;
  readonly numero_contrato: string;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly fecha_entrega_animal: string;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly adoptante_nombre_completo: string;
}

interface HitoSeguimientoDTO {
  readonly id: string;
  readonly contrato_id: string;
  readonly numero_hito: number;
  readonly tipo_verificacion: TipoVerificacionSeguimiento;
  readonly fecha_programada: string;
  readonly fecha_limite_tolerancia: string;
  readonly estado_hito: EstadoHitoSeguimiento;
}

interface ReporteVisitaDTO {
  readonly id: string;
  readonly calendario_seguimiento_id: string;
  readonly fecha_ejecucion: string;
  readonly condicion_fisica: CondicionFisicaPostAdopcion;
  readonly estado_entorno: EstadoEntornoPostAdopcion;
  readonly carnet_vacunas_al_dia: boolean;
  readonly calificacion_general: CalificacionGeneralVisita;
  readonly observaciones: string;
  readonly evidencia_url: string | null;
}

interface AlertaContratoDTO {
  readonly id: string;
  readonly contrato_id: string;
  readonly reporte_visita_id: string | null;
  readonly fecha_generacion: string;
  readonly origen_alerta: OrigenAlertaBienestar;
  readonly severidad: SeveridadAlerta;
  readonly descripcion_riesgo: string;
  readonly estado_alerta: EstadoAlertaBienestar;
  readonly resolucion_tomada: string | null;
}

interface AlertaGlobalDTO extends AlertaContratoDTO {
  readonly numero_contrato: string;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
}

interface SeguimientoContratoResponse {
  readonly contrato: {
    readonly id: string;
    readonly numero_contrato: string;
    readonly fecha_entrega_animal: string;
    readonly estado_contrato: EstadoContratoAdopcion;
  };
  readonly animal: {
    readonly id: string;
    readonly codigo_unico_animal: string;
    readonly nombre_temporal: string;
    readonly estado_actual: EstadoAnimal;
  };
  readonly hitos: HitoSeguimientoDTO[];
  readonly reportes: ReporteVisitaDTO[];
  readonly alertas: AlertaContratoDTO[];
}

interface ExpedienteRevocatoriaDTO {
  readonly id: string;
  readonly contrato_id: string;
  readonly alerta_origen_id: string;
  readonly codigo_expediente: string;
  readonly causal_revocatoria: CausalRevocatoria;
  readonly estado_expediente: EstadoExpedienteRevocatoria;
  readonly fecha_ejecucion_recuperacion: string | null;
  readonly numero_contrato?: string;
  readonly codigo_unico_animal?: string;
  readonly nombre_temporal?: string;
}

interface VerificarJobResponse {
  readonly fecha_referencia: string;
  readonly hitos_marcados_atrasados?: number;
  readonly compromisos_vencidos?: number;
  readonly alertas_creadas_count: number;
}

interface FeedbackState {
  readonly kind: 'error' | 'success' | 'info';
  readonly title: string;
  readonly details?: readonly string[];
}

const HITO_DIAS_LABELS: Record<number, string> = {
  1: 'Día 30',
  2: 'Día 90',
  3: 'Día 180',
};

function formatDateShort(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('es-BO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export default function SeguimientoPage() {
  const { user } = useAuth();
  const router = useRouter();
  const strategy = useMemo(
    () => (user ? roleNavigationContext.forRole(user.rol) : null),
    [user],
  );
  const canAccessSeguimiento = Boolean(
    strategy?.visibleNavIds.includes('seguimiento'),
  );
  const canGradeSeguimiento = strategy?.canGradeSeguimiento ?? false;
  const canCreateRescate = strategy?.canCreateRescate ?? false;

  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [contratos, setContratos] = useState<ContratoResumenDTO[]>([]);
  const [selectedContratoId, setSelectedContratoId] = useState<string>('');
  const [loadingContratos, setLoadingContratos] = useState(true);

  const [seguimiento, setSeguimiento] =
    useState<SeguimientoContratoResponse | null>(null);
  const [loadingSeguimiento, setLoadingSeguimiento] = useState(false);

  const [alertasGlobales, setAlertasGlobales] = useState<AlertaGlobalDTO[]>([]);
  const [loadingAlertas, setLoadingAlertas] = useState(false);

  // Expedientes de revocatoria persistidos en BD (GET /api/seguimiento/revocatorias)
  const [expedientes, setExpedientes] = useState<ExpedienteRevocatoriaDTO[]>([]);

  // Modal calificar hito
  const [hitoTarget, setHitoTarget] = useState<HitoSeguimientoDTO | null>(null);
  const [reporteForm, setReporteForm] = useState({
    condicion_fisica: CondicionFisicaPostAdopcion.Optima as CondicionFisicaPostAdopcion,
    estado_entorno: EstadoEntornoPostAdopcion.Adecuado as EstadoEntornoPostAdopcion,
    carnet_vacunas_al_dia: true,
    calificacion_general: CalificacionGeneralVisita.Optimo as CalificacionGeneralVisita,
    observaciones: '',
    evidencia_url: '',
  });

  // Modal denuncia externa
  const [denunciaOpen, setDenunciaOpen] = useState(false);
  const [denunciaForm, setDenunciaForm] = useState({
    contrato_id: '',
    descripcion_externa: '',
  });

  // Modal resolver / investigar alerta
  const [alertaResolverTarget, setAlertaResolverTarget] = useState<{
    id: string;
    estado_actual: EstadoAlertaBienestar;
    descripcion: string;
  } | null>(null);
  const [resolverForm, setResolverForm] = useState({
    estado_alerta: EstadoAlertaBienestar.EnInvestigacion as EstadoAlertaBienestar,
    resolucion_tomada: '',
  });

  // Modal abrir revocatoria
  const [revocatoriaTarget, setRevocatoriaTarget] = useState<{
    contrato_id: string;
    alerta_id: string;
    numero_contrato: string;
  } | null>(null);
  const [revocatoriaForm, setRevocatoriaForm] = useState({
    causal_revocatoria: CausalRevocatoria.Maltrato as CausalRevocatoria,
  });

  // Modal ejecutar revocatoria
  const [ejecutarExpTarget, setEjecutarExpTarget] =
    useState<ExpedienteRevocatoriaDTO | null>(null);
  const [ejecutarActaUrl, setEjecutarActaUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const showError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiClientError) {
      setFeedback({ kind: 'error', title: err.message, details: err.details });
    } else {
      setFeedback({ kind: 'error', title: fallback });
    }
  }, []);

  const cargarContratos = useCallback(async () => {
    if (!canAccessSeguimiento) {
      setLoadingContratos(false);
      return;
    }
    setLoadingContratos(true);
    try {
      const data = await apiFetch<ContratoResumenDTO[]>('/contratos');
      setContratos(data);
      setSelectedContratoId((prev) => {
        if (prev && data.some((c) => c.id === prev)) return prev;
        return data[0]?.id ?? '';
      });
    } catch (err) {
      showError(err, 'No se pudieron cargar los contratos de adopción.');
    } finally {
      setLoadingContratos(false);
    }
  }, [canAccessSeguimiento, showError]);

  const cargarSeguimiento = useCallback(
    async (contratoId: string) => {
      if (!canAccessSeguimiento || !contratoId) {
        setSeguimiento(null);
        return;
      }
      setLoadingSeguimiento(true);
      try {
        const data = await apiFetch<SeguimientoContratoResponse>(
          `/seguimiento/contratos/${contratoId}`,
        );
        setSeguimiento(data);
      } catch (err) {
        showError(err, 'No se pudo cargar el calendario de seguimiento.');
      } finally {
        setLoadingSeguimiento(false);
      }
    },
    [canAccessSeguimiento, showError],
  );

  const cargarAlertasGlobales = useCallback(async () => {
    if (!canAccessSeguimiento || !canGradeSeguimiento) return;
    setLoadingAlertas(true);
    try {
      const data = await apiFetch<AlertaGlobalDTO[]>('/seguimiento/alertas');
      setAlertasGlobales(data);
    } catch (err) {
      showError(err, 'No se pudieron cargar las alertas de bienestar.');
    } finally {
      setLoadingAlertas(false);
    }
  }, [canAccessSeguimiento, canGradeSeguimiento, showError]);

  const cargarExpedientes = useCallback(async () => {
    if (!canAccessSeguimiento || !canGradeSeguimiento) return;
    try {
      const data = await apiFetch<ExpedienteRevocatoriaDTO[]>(
        '/seguimiento/revocatorias',
      );
      setExpedientes(data);
    } catch (err) {
      showError(err, 'No se pudieron cargar los expedientes de revocatoria.');
    }
  }, [canAccessSeguimiento, canGradeSeguimiento, showError]);

  useEffect(() => {
    if (strategy && !canAccessSeguimiento) {
      router.replace(strategy.defaultRoute);
      return;
    }
    if (!canAccessSeguimiento) return;
    void cargarContratos();
    void cargarAlertasGlobales();
    void cargarExpedientes();
  }, [
    strategy,
    canAccessSeguimiento,
    router,
    cargarContratos,
    cargarAlertasGlobales,
    cargarExpedientes,
  ]);

  useEffect(() => {
    if (canAccessSeguimiento && selectedContratoId) {
      void cargarSeguimiento(selectedContratoId);
    }
  }, [canAccessSeguimiento, selectedContratoId, cargarSeguimiento]);

  const refreshAll = async () => {
    await Promise.all([
      cargarContratos(),
      selectedContratoId ? cargarSeguimiento(selectedContratoId) : Promise.resolve(),
      cargarAlertasGlobales(),
      cargarExpedientes(),
    ]);
  };

  const handleVerificarAtrasos = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch<VerificarJobResponse>(
        '/seguimiento/hitos/verificar-atrasos',
        { method: 'POST', body: {} },
      );
      setFeedback({
        kind: 'info',
        title: `Verificación de atrasos (${res.fecha_referencia}): ${res.hitos_marcados_atrasados ?? 0} hitos atrasados, ${res.alertas_creadas_count} alertas generadas.`,
      });
      await refreshAll();
    } catch (err) {
      showError(err, 'No se pudo verificar los atrasos.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerificarEsterilizaciones = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch<VerificarJobResponse>(
        '/seguimiento/verificar-esterilizaciones',
        { method: 'POST', body: {} },
      );
      setFeedback({
        kind: 'info',
        title: `Esterilizaciones diferidas (${res.fecha_referencia}): ${res.compromisos_vencidos ?? 0} compromisos vencidos, ${res.alertas_creadas_count} alertas generadas.`,
      });
      await refreshAll();
    } catch (err) {
      showError(err, 'No se pudieron verificar las esterilizaciones.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegistrarReporteHito = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hitoTarget) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        alerta: AlertaContratoDTO | null;
        contrato_cerrado: boolean;
      }>(`/seguimiento/hitos/${hitoTarget.id}/reporte`, {
        method: 'POST',
        body: {
          condicion_fisica: reporteForm.condicion_fisica,
          estado_entorno: reporteForm.estado_entorno,
          carnet_vacunas_al_dia: reporteForm.carnet_vacunas_al_dia,
          calificacion_general: reporteForm.calificacion_general,
          observaciones: reporteForm.observaciones.trim(),
          evidencia_url: reporteForm.evidencia_url.trim() || undefined,
        },
      });
      setHitoTarget(null);
      setReporteForm({
        condicion_fisica: CondicionFisicaPostAdopcion.Optima,
        estado_entorno: EstadoEntornoPostAdopcion.Adecuado,
        carnet_vacunas_al_dia: true,
        calificacion_general: CalificacionGeneralVisita.Optimo,
        observaciones: '',
        evidencia_url: '',
      });
      setFeedback({
        kind: res.alerta ? 'error' : 'success',
        title: res.contrato_cerrado
          ? '¡Hito calificado! Los 3 hitos se completaron sin alertas abiertas: contrato Finalizado Exitoso.'
          : res.alerta
            ? 'Reporte guardado. Se generó una alerta automática de riesgo de bienestar.'
            : 'Reporte de visita post-adopción registrado correctamente.',
      });
      await refreshAll();
    } catch (err) {
      showError(err, 'No se pudo registrar el reporte del hito.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegistrarDenunciaExterna = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/seguimiento/alertas', {
        method: 'POST',
        body: {
          contrato_id: denunciaForm.contrato_id,
          descripcion_externa: denunciaForm.descripcion_externa.trim(),
        },
      });
      setDenunciaOpen(false);
      setDenunciaForm({ contrato_id: '', descripcion_externa: '' });
      setFeedback({
        kind: 'error',
        title: 'Denuncia externa registrada: alerta Crítica abierta (revocatoria habilitada).',
      });
      await refreshAll();
    } catch (err) {
      showError(err, 'No se pudo registrar la denuncia externa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolverAlerta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertaResolverTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/seguimiento/alertas/${alertaResolverTarget.id}/resolver`, {
        method: 'PATCH',
        body: {
          estado_alerta: resolverForm.estado_alerta,
          resolucion_tomada: resolverForm.resolucion_tomada.trim() || undefined,
        },
      });
      setAlertaResolverTarget(null);
      setResolverForm({
        estado_alerta: EstadoAlertaBienestar.EnInvestigacion,
        resolucion_tomada: '',
      });
      setFeedback({
        kind: 'success',
        title: 'Estado de la alerta actualizado.',
      });
      await refreshAll();
    } catch (err) {
      showError(err, 'No se pudo actualizar la alerta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAbrirRevocatoria = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revocatoriaTarget) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ expediente: ExpedienteRevocatoriaDTO }>(
        '/seguimiento/revocatorias',
        {
          method: 'POST',
          body: {
            contrato_id: revocatoriaTarget.contrato_id,
            alerta_origen_id: revocatoriaTarget.alerta_id,
            causal_revocatoria: revocatoriaForm.causal_revocatoria,
          },
        },
      );
      setExpedientes((prev) => [res.expediente, ...prev]);
      setRevocatoriaTarget(null);
      setFeedback({
        kind: 'info',
        title: `Expediente de revocatoria ${res.expediente.codigo_expediente} abierto.`,
      });
      await refreshAll();
    } catch (err) {
      showError(err, 'No se pudo abrir el expediente de revocatoria.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEjecutarRevocatoria = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ejecutarExpTarget) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ expediente: ExpedienteRevocatoriaDTO }>(
        `/seguimiento/revocatorias/${ejecutarExpTarget.id}/ejecutar`,
        {
          method: 'POST',
          body: {
            acta_recuperacion_url: ejecutarActaUrl.trim() || undefined,
          },
        },
      );
      setExpedientes((prev) =>
        prev.map((ex) => (ex.id === res.expediente.id ? res.expediente : ex)),
      );
      setEjecutarExpTarget(null);
      setEjecutarActaUrl('');
      setFeedback({
        kind: 'success',
        title: `Revocatoria ${res.expediente.codigo_expediente} ejecutada (RF-15): contrato revocado y animal reingresado a EnTratamiento.`,
      });
      await refreshAll();
    } catch (err) {
      showError(err, 'No se pudo ejecutar la revocatoria.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user || !strategy || !canAccessSeguimiento) {
    return <LoadingState label="Redirigiendo a tu módulo asignado..." />;
  }

  return (
    <div className="space-y-5">
      {/* Encabezado + Acciones rápidas */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Calendario de Seguimiento Post-Adopción
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Control de hitos (Día 30, 90, 180), alertas de bienestar (RN-05) y revocatoria de rescate (RF-15).
          </p>
        </div>

        {canGradeSeguimiento && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleVerificarAtrasos()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <CalendarClock className="h-3.5 w-3.5 text-[#F59E0B]" />
              Verificar atrasos
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleVerificarEsterilizaciones()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Stethoscope className="h-3.5 w-3.5 text-[#0D9488]" />
              Verificar esterilizaciones
            </button>
            <button
              type="button"
              onClick={() => {
                setDenunciaForm({
                  contrato_id: selectedContratoId || contratos[0]?.id || '',
                  descripcion_externa: '',
                });
                setDenunciaOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EF4444] px-3 py-2 text-xs font-semibold text-white hover:bg-red-600"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Registrar denuncia externa
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <FeedbackBanner
          kind={feedback.kind}
          title={feedback.title}
          details={feedback.details}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Selector de contrato */}
      <div className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="contrato-selector"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1"
          >
            Contrato de adopción seleccionado
          </label>
          {loadingContratos ? (
            <p className="text-xs text-slate-400">Cargando contratos...</p>
          ) : contratos.length === 0 ? (
            <p className="text-xs text-slate-500">
              No hay contratos de adopción registrados.
            </p>
          ) : (
            <select
              id="contrato-selector"
              value={selectedContratoId}
              onChange={(e) => setSelectedContratoId(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#0D9488] focus:outline-none"
            >
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero_contrato} · {c.nombre_temporal} ({c.codigo_unico_animal}) —{' '}
                  {c.adoptante_nombre_completo} [{c.estado_contrato}]
                </option>
              ))}
            </select>
          )}
        </div>

        {seguimiento && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <StatusBadge status={seguimiento.contrato.estado_contrato} />
            <StatusBadge status={seguimiento.animal.estado_actual} />
          </div>
        )}
      </div>

      {/* Línea de tiempo de hitos */}
      {loadingSeguimiento ? (
        <LoadingState label="Cargando hitos de seguimiento..." />
      ) : !seguimiento ? (
        <EmptyState
          title="Selecciona un contrato"
          description="Elige un contrato vigente o finalizado para visualizar sus hitos de Día 30, Día 90 y Día 180."
        />
      ) : (
        <div className="card-surface p-5 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#0D9488]" />
              <h2 className="text-sm font-bold text-slate-900">
                Línea de Tiempo: Hitos Día 30, Día 90 y Día 180
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Entrega: {seguimiento.contrato.fecha_entrega_animal}
            </span>
          </div>

          {!canGradeSeguimiento && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
              La verificación y calificación oficial de cada hito es realizada exclusivamente por un evaluador autorizado del refugio durante la visita o videollamada programada.
            </div>
          )}

          {/* Horizontal en escritorio, vertical en móvil */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {seguimiento.hitos.map((hito) => {
              const esRiesgo =
                hito.estado_hito === EstadoHitoSeguimiento.Atrasado ||
                hito.estado_hito === EstadoHitoSeguimiento.Incumplido;
              const reportesHito = seguimiento.reportes.filter(
                (r) => r.calendario_seguimiento_id === hito.id,
              );
              const diaLabel =
                HITO_DIAS_LABELS[hito.numero_hito] ?? `Hito ${hito.numero_hito}`;

              return (
                <div
                  key={hito.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    esRiesgo
                      ? 'border-red-300 bg-red-50/40'
                      : hito.estado_hito === EstadoHitoSeguimiento.Cumplido
                        ? 'border-emerald-200 bg-emerald-50/30'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Hito {hito.numero_hito}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">
                          {diaLabel}
                        </h3>
                      </div>
                      <StatusBadge status={hito.estado_hito} />
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <p>
                        Modalidad: <strong>{hito.tipo_verificacion}</strong>
                      </p>
                      <p className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        Programado: {hito.fecha_programada}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tolerancia hasta: {hito.fecha_limite_tolerancia}
                      </p>
                    </div>

                    {reportesHito.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
                        {reportesHito.map((rep) => (
                          <div
                            key={rep.id}
                            className="rounded-xl bg-white border border-[#E2E8F0] p-2.5 text-[11px] space-y-1"
                          >
                            <div className="flex items-center justify-between font-semibold">
                              <span className="text-slate-800">
                                Calificación: {rep.calificacion_general}
                              </span>
                              <span className="text-slate-400">
                                {formatDateShort(rep.fecha_ejecucion)}
                              </span>
                            </div>
                            <p className="text-slate-600">
                              Física: {rep.condicion_fisica} · Entorno:{' '}
                              {rep.estado_entorno}
                            </p>
                            <p className="text-slate-500 italic">
                              {rep.observaciones}
                            </p>
                            {isSafeHttpUrl(rep.evidencia_url) && (
                              <a
                                href={rep.evidencia_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-block font-medium text-[#0D9488] underline break-all"
                              >
                                Ver evidencia de visita
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {canGradeSeguimiento &&
                    seguimiento.contrato.estado_contrato ===
                      EstadoContratoAdopcion.Vigente && (
                      <button
                        type="button"
                        onClick={() => setHitoTarget(hito)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Registrar Visita / Calificar
                      </button>
                    )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Expedientes de Revocatoria abiertos en sesión */}
      {canCreateRescate && expedientes.length > 0 && (
        <div className="card-surface p-5 space-y-3 border-red-200">
          <div className="flex items-center gap-2">
            <Gavel className="h-4 w-4 text-[#EF4444]" />
            <h2 className="text-sm font-bold text-slate-900">
              Expedientes de Revocatoria Activos (RF-15)
            </h2>
          </div>
          <div className="space-y-2">
            {expedientes.map((exp) => (
              <div
                key={exp.id}
                className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50/40 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-xs space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#EF4444]">
                      {exp.codigo_expediente}
                    </span>
                    <StatusBadge status={exp.estado_expediente} />
                  </div>
                  <p className="text-slate-700">
                    Causal: <strong>{exp.causal_revocatoria}</strong>
                  </p>
                  {(exp.numero_contrato ||
                    exp.nombre_temporal ||
                    exp.codigo_unico_animal) && (
                    <p className="text-slate-600">
                      {exp.numero_contrato ? (
                        <>
                          Contrato:{' '}
                          <strong className="font-mono">
                            {exp.numero_contrato}
                          </strong>
                        </>
                      ) : null}
                      {exp.numero_contrato &&
                      (exp.nombre_temporal || exp.codigo_unico_animal)
                        ? ' · '
                        : ''}
                      {exp.nombre_temporal ? (
                        <strong>{exp.nombre_temporal}</strong>
                      ) : null}
                      {exp.codigo_unico_animal ? (
                        <span className="font-mono text-slate-500">
                          {' '}
                          ({exp.codigo_unico_animal})
                        </span>
                      ) : null}
                    </p>
                  )}
                </div>
                {(exp.estado_expediente === EstadoExpedienteRevocatoria.Abierto ||
                  exp.estado_expediente ===
                    EstadoExpedienteRevocatoria.EnEjecucion) && (
                  <button
                    type="button"
                    onClick={() => setEjecutarExpTarget(exp)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EF4444] px-3 py-2 text-xs font-semibold text-white hover:bg-red-600"
                  >
                    <AlertOctagon className="h-3.5 w-3.5" />
                    Ejecutar Revocatoria
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Panel de Alertas de Riesgo de Bienestar */}
      <div className="card-surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#EF4444]" />
            <h2 className="text-sm font-bold text-slate-900">
              Alertas de Riesgo de Bienestar (RN-05)
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {canGradeSeguimiento
              ? `${alertasGlobales.length} alertas registradas`
              : `${seguimiento?.alertas.length ?? 0} alertas en el contrato`}
          </span>
        </div>

        {canGradeSeguimiento ? (
          loadingAlertas ? (
            <LoadingState label="Cargando alertas de bienestar..." />
          ) : alertasGlobales.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No existen alertas de bienestar registradas en el sistema.
            </p>
          ) : (
            <div className="space-y-2.5">
              {alertasGlobales.map((al) => {
                const modificable =
                  al.estado_alerta === EstadoAlertaBienestar.Abierta ||
                  al.estado_alerta === EstadoAlertaBienestar.EnInvestigacion;

                return (
                  <div
                    key={al.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0D9488]">
                          {al.numero_contrato}
                        </span>
                        <span className="text-xs font-semibold text-slate-800">
                          {al.nombre_temporal} ({al.codigo_unico_animal})
                        </span>
                        <StatusBadge status={al.severidad} />
                        <StatusBadge status={al.estado_alerta} />
                      </div>
                      <p className="text-xs text-slate-700 break-words">
                        <strong>{al.origen_alerta}:</strong>{' '}
                        {al.descripcion_riesgo}
                      </p>
                      {al.resolucion_tomada && (
                        <p className="text-[11px] text-emerald-700">
                          Resolución: {al.resolucion_tomada}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        Generada: {formatDateShort(al.fecha_generacion)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      {modificable && (
                        <button
                          type="button"
                          onClick={() => {
                            setAlertaResolverTarget({
                              id: al.id,
                              estado_actual: al.estado_alerta,
                              descripcion: al.descripcion_riesgo,
                            });
                            setResolverForm({
                              estado_alerta:
                                al.estado_alerta ===
                                EstadoAlertaBienestar.Abierta
                                  ? EstadoAlertaBienestar.EnInvestigacion
                                  : EstadoAlertaBienestar.Resuelta,
                              resolucion_tomada: '',
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                          Resolver / Investigar
                        </button>
                      )}
                      {canCreateRescate &&
                        modificable &&
                        al.estado_contrato === EstadoContratoAdopcion.Vigente && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevocatoriaTarget({
                                contrato_id: al.contrato_id,
                                alerta_id: al.id,
                                numero_contrato: al.numero_contrato,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EF4444] px-3 py-2 text-xs font-semibold text-white hover:bg-red-600"
                          >
                            <Gavel className="h-3.5 w-3.5" />
                            Abrir Revocatoria
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : !seguimiento || seguimiento.alertas.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            El contrato seleccionado no registra alertas de bienestar.
          </p>
        ) : (
          <div className="space-y-2.5">
            {seguimiento.alertas.map((al) => (
              <div
                key={al.id}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={al.severidad} />
                  <StatusBadge status={al.estado_alerta} />
                  <span className="font-semibold text-slate-700">
                    {al.origen_alerta}
                  </span>
                </div>
                <p className="text-slate-700">{al.descripcion_riesgo}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL: REGISTRAR VISITA / CALIFICAR HITO */}
      <Modal
        open={Boolean(hitoTarget)}
        onClose={() => setHitoTarget(null)}
        title={
          hitoTarget
            ? `Calificar Hito ${hitoTarget.numero_hito} (${HITO_DIAS_LABELS[hitoTarget.numero_hito] ?? ''})`
            : 'Calificar hito'
        }
        subtitle="Calificaciones Deficiente o Critico disparan automáticamente una alerta de riesgo (RN-05)."
      >
        <form onSubmit={handleRegistrarReporteHito} className="space-y-3.5 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Condición física
              </label>
              <select
                value={reporteForm.condicion_fisica}
                onChange={(e) =>
                  setReporteForm((p) => ({
                    ...p,
                    condicion_fisica: e.target
                      .value as CondicionFisicaPostAdopcion,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                {Object.values(CondicionFisicaPostAdopcion).map((cf) => (
                  <option key={cf} value={cf}>
                    {cf}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estado del entorno
              </label>
              <select
                value={reporteForm.estado_entorno}
                onChange={(e) =>
                  setReporteForm((p) => ({
                    ...p,
                    estado_entorno: e.target.value as EstadoEntornoPostAdopcion,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                {Object.values(EstadoEntornoPostAdopcion).map((ee) => (
                  <option key={ee} value={ee}>
                    {ee}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Calificación general
              </label>
              <select
                value={reporteForm.calificacion_general}
                onChange={(e) =>
                  setReporteForm((p) => ({
                    ...p,
                    calificacion_general: e.target
                      .value as CalificacionGeneralVisita,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                {Object.values(CalificacionGeneralVisita).map((cg) => (
                  <option key={cg} value={cg}>
                    {cg}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 self-end rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={reporteForm.carnet_vacunas_al_dia}
                onChange={(e) =>
                  setReporteForm((p) => ({
                    ...p,
                    carnet_vacunas_al_dia: e.target.checked,
                  }))
                }
                className="accent-[#0D9488]"
              />
              <span>Carnet de vacunas al día</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Observaciones de la visita
            </label>
            <textarea
              required
              rows={3}
              value={reporteForm.observaciones}
              onChange={(e) =>
                setReporteForm((p) => ({ ...p, observaciones: e.target.value }))
              }
              placeholder="Estado nutricional, higiene, comportamiento..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL de evidencia (opcional, https://)
            </label>
            <input
              type="url"
              value={reporteForm.evidencia_url}
              onChange={(e) =>
                setReporteForm((p) => ({ ...p, evidencia_url: e.target.value }))
              }
              placeholder="https://..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setHitoTarget(null)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Guardar reporte
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: REGISTRAR DENUNCIA EXTERNA */}
      <Modal
        open={denunciaOpen}
        onClose={() => setDenunciaOpen(false)}
        title="Registrar Denuncia Externa"
        subtitle="Genera inmediatamente una alerta Crítica con revocatoria habilitada."
      >
        <form onSubmit={handleRegistrarDenunciaExterna} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Contrato afectado
            </label>
            <select
              required
              value={denunciaForm.contrato_id}
              onChange={(e) =>
                setDenunciaForm((p) => ({ ...p, contrato_id: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            >
              <option value="">Selecciona un contrato...</option>
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero_contrato} · {c.nombre_temporal} ({c.adoptante_nombre_completo})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Descripción de la denuncia
            </label>
            <textarea
              required
              rows={3}
              value={denunciaForm.descripcion_externa}
              onChange={(e) =>
                setDenunciaForm((p) => ({
                  ...p,
                  descripcion_externa: e.target.value,
                }))
              }
              placeholder="Detalle de la denuncia recibida por vecinos o inspectores..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setDenunciaOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !denunciaForm.contrato_id}
              className="rounded-xl bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
            >
              Crear Alerta Crítica
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: RESOLVER / INVESTIGAR ALERTA */}
      <Modal
        open={Boolean(alertaResolverTarget)}
        onClose={() => setAlertaResolverTarget(null)}
        title="Investigar o Resolver Alerta"
        subtitle={alertaResolverTarget?.descripcion}
      >
        <form onSubmit={handleResolverAlerta} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nuevo estado de la alerta
            </label>
            <select
              value={resolverForm.estado_alerta}
              onChange={(e) =>
                setResolverForm((p) => ({
                  ...p,
                  estado_alerta: e.target.value as EstadoAlertaBienestar,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            >
              {alertaResolverTarget?.estado_actual ===
                EstadoAlertaBienestar.Abierta && (
                <option value={EstadoAlertaBienestar.EnInvestigacion}>
                  EnInvestigacion
                </option>
              )}
              <option value={EstadoAlertaBienestar.Resuelta}>Resuelta</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Resolución / Acciones tomadas{' '}
              {resolverForm.estado_alerta === EstadoAlertaBienestar.Resuelta
                ? '(obligatorio)'
                : '(opcional)'}
            </label>
            <textarea
              required={
                resolverForm.estado_alerta === EstadoAlertaBienestar.Resuelta
              }
              rows={3}
              value={resolverForm.resolucion_tomada}
              onChange={(e) =>
                setResolverForm((p) => ({
                  ...p,
                  resolucion_tomada: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setAlertaResolverTarget(null)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Actualizar alerta
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ABRIR REVOCATORIA */}
      <Modal
        open={Boolean(revocatoriaTarget)}
        onClose={() => setRevocatoriaTarget(null)}
        title="Abrir Expediente de Revocatoria"
        subtitle={
          revocatoriaTarget
            ? `Contrato ${revocatoriaTarget.numero_contrato}`
            : undefined
        }
      >
        <form onSubmit={handleAbrirRevocatoria} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Causal de revocatoria
            </label>
            <select
              value={revocatoriaForm.causal_revocatoria}
              onChange={(e) =>
                setRevocatoriaForm({
                  causal_revocatoria: e.target.value as CausalRevocatoria,
                })
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            >
              {Object.values(CausalRevocatoria).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setRevocatoriaTarget(null)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
            >
              Abrir Expediente
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: EJECUTAR REVOCATORIA */}
      <Modal
        open={Boolean(ejecutarExpTarget)}
        onClose={() => setEjecutarExpTarget(null)}
        title="Ejecutar Revocatoria de Rescate (RF-15)"
        subtitle={
          ejecutarExpTarget
            ? `Expediente ${ejecutarExpTarget.codigo_expediente}`
            : undefined
        }
      >
        <form onSubmit={handleEjecutarRevocatoria} className="space-y-3.5 text-sm">
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            Esta acción revoca el contrato vigente, invalida el alta médica previa y retorna al animal al estado <strong>EnTratamiento</strong> de forma atómica.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL acta de recuperación (opcional, https://)
            </label>
            <input
              type="url"
              value={ejecutarActaUrl}
              onChange={(e) => setEjecutarActaUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setEjecutarExpTarget(null)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
            >
              Confirmar Ejecución
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
