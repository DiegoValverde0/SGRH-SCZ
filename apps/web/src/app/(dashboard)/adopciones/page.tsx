'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileCheck2,
  Home,
  Plus,
  QrCode,
  XCircle,
} from 'lucide-react';
import {
  EstadoAnimal,
  EstadoContratoAdopcion,
  EstadoSolicitudAdopcion,
  PerfilEvaluacionAdopcion,
  ResultadoVisitaDomiciliaria,
  RolUsuario,
  TipoCalendarioHitos,
  TipoVivienda,
  type ResultadoCompatibilidadAdopcion,
} from '@sgrh/domain';
import {
  ApiClientError,
  apiFetch,
  downloadContratoPdf,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleNavigationContext } from '@/lib/strategies/nav.strategies';
import {
  EmptyState,
  FeedbackBanner,
  LoadingState,
  Modal,
  ScoreGauge,
  StatusBadge,
} from '@/components/UiPrimitives';
import { QrCodePreview } from '@/components/QrCodePreview';

interface SolicitudListadoDTO {
  readonly id: string;
  readonly codigo_solicitud: string;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly animal_estado_actual: EstadoAnimal;
  readonly postulante_id: string;
  readonly postulante_nombre_completo: string;
  readonly ci_documento: string;
  readonly direccion_domicilio: string;
  readonly telefono_contacto: string | null;
  readonly evaluador_usuario_id: string | null;
  readonly fecha_postulacion: string;
  readonly puntaje_idoneidad: number | null;
  readonly estado_solicitud: EstadoSolicitudAdopcion;
  readonly motivo_rechazo: string | null;
  readonly version: number;
}

interface ContratoListadoDTO {
  readonly id: string;
  readonly solicitud_id: string;
  readonly codigo_solicitud: string;
  readonly numero_contrato: string;
  readonly hash_verificacion_qr: string;
  readonly fecha_firma: string;
  readonly fecha_entrega_animal: string;
  readonly clausulas_especiales: string | null;
  readonly documento_pdf_url: string | null;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly animal_id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly postulante_id: string;
  readonly adoptante_nombre_completo: string;
  readonly ci_documento: string;
  readonly direccion_domicilio: string;
  readonly telefono_contacto: string | null;
  readonly verificacion_qr_path: string;
}

interface AnimalAdopcionDTO {
  readonly id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly especie: string;
  readonly raza_mestizaje: string;
  readonly edad_estimada_meses: number;
  readonly tamano: string;
}

interface CuestionarioResponse {
  readonly solicitud: SolicitudListadoDTO;
  readonly evaluacion: ResultadoCompatibilidadAdopcion;
}

interface AprobarResponse {
  readonly solicitud_aprobada: SolicitudListadoDTO;
  readonly solicitudes_canceladas_count: number;
}

interface GenerarContratoResponse {
  readonly contrato: {
    readonly id: string;
    readonly numero_contrato: string;
    readonly hash_verificacion_qr: string;
  };
  readonly verificacion_qr_path: string;
}

type TabAdopciones = 'solicitudes' | 'contratos';

interface FeedbackState {
  readonly kind: 'error' | 'success' | 'info';
  readonly title: string;
  readonly details?: readonly string[];
}

function formatDateShort(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('es-BO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

const ESTADOS_RETIRABLES = new Set<EstadoSolicitudAdopcion>([
  EstadoSolicitudAdopcion.Recibida,
  EstadoSolicitudAdopcion.EnEvaluacionCuestionario,
  EstadoSolicitudAdopcion.VisitaProgramada,
  EstadoSolicitudAdopcion.Aprobada,
]);

export default function AdopcionesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const strategy = useMemo(
    () => (user ? roleNavigationContext.forRole(user.rol) : null),
    [user],
  );
  const canAccessAdopciones = Boolean(
    strategy?.visibleNavIds.includes('adopciones'),
  );
  const canEvaluateAdoptions = strategy?.canEvaluateAdoptions ?? false;
  const isPostulante = user?.rol === RolUsuario.PostulanteAdoptante;
  const canRetirar = isPostulante || canEvaluateAdoptions;

  const [tab, setTab] = useState<TabAdopciones>('solicitudes');
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [originUrl, setOriginUrl] = useState<string>('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOriginUrl(window.location.origin);
    }
  }, []);

  // Solicitudes y contratos
  const [solicitudes, setSolicitudes] = useState<SolicitudListadoDTO[]>([]);
  const [loadingSolicitudes, setLoadingSolicitudes] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [evaluacionesMap, setEvaluacionesMap] = useState<
    Record<string, ResultadoCompatibilidadAdopcion>
  >({});

  const [contratos, setContratos] = useState<ContratoListadoDTO[]>([]);
  const [loadingContratos, setLoadingContratos] = useState(false);

  // Modal postular
  const [postularOpen, setPostularOpen] = useState(false);
  const [animalesListos, setAnimalesListos] = useState<AnimalAdopcionDTO[]>([]);
  const [loadingAnimales, setLoadingAnimales] = useState(false);
  const [animalSeleccionadoId, setAnimalSeleccionadoId] = useState('');

  // Form Cuestionario
  const [cuestionarioForm, setCuestionarioForm] = useState({
    tipo_vivienda: TipoVivienda.Casa as TipoVivienda,
    es_vivienda_propia: true,
    autorizacion_arrendador: true,
    tiene_cerramiento: true,
    hay_ninos_menores: false,
    otras_mascotas_detalle: '',
    horas_solo_al_dia: 4,
    presupuesto_mensual_estimado: 450,
    perfil_evaluacion: PerfilEvaluacionAdopcion.Estandar as PerfilEvaluacionAdopcion,
  });

  // Form Visita Domiciliaria
  const [visitaForm, setVisitaForm] = useState({
    resultado_visita: ResultadoVisitaDomiciliaria.Aprobada as ResultadoVisitaDomiciliaria,
    fecha_programada: new Date().toISOString().slice(0, 10),
    fecha_realizada: new Date().toISOString().slice(0, 10),
    hallazgos_entorno: '',
    evidencia_fotografica_url: '',
  });

  // Modal Generar Contrato QR
  const [contratoModalOpen, setContratoModalOpen] = useState(false);
  const [contratoForm, setContratoForm] = useState({
    tipo_calendario: TipoCalendarioHitos.Estandar30_90_180 as TipoCalendarioHitos,
    fecha_entrega_animal: new Date().toISOString().slice(0, 10),
    clausulas_especiales: '',
  });

  const [submitting, setSubmitting] = useState(false);

  const showError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiClientError) {
      setFeedback({ kind: 'error', title: err.message, details: err.details });
    } else {
      setFeedback({ kind: 'error', title: fallback });
    }
  }, []);

  const cargarSolicitudes = useCallback(async () => {
    if (!canAccessAdopciones) {
      setLoadingSolicitudes(false);
      return;
    }
    setLoadingSolicitudes(true);
    try {
      const data = await apiFetch<SolicitudListadoDTO[]>('/solicitudes-adopcion');
      setSolicitudes(data);
      setSelectedId((prev) => {
        if (prev && data.some((s) => s.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      showError(err, 'No se pudieron cargar las solicitudes de adopción.');
    } finally {
      setLoadingSolicitudes(false);
    }
  }, [canAccessAdopciones, showError]);

  const cargarContratos = useCallback(async () => {
    if (!canAccessAdopciones) {
      setLoadingContratos(false);
      return;
    }
    setLoadingContratos(true);
    try {
      const data = await apiFetch<ContratoListadoDTO[]>('/contratos');
      setContratos(data);
    } catch (err) {
      showError(err, 'No se pudieron cargar los contratos de adopción.');
    } finally {
      setLoadingContratos(false);
    }
  }, [canAccessAdopciones, showError]);

  useEffect(() => {
    if (strategy && !canAccessAdopciones) {
      router.replace(strategy.defaultRoute);
      return;
    }
    if (!canAccessAdopciones) return;
    if (tab === 'solicitudes') {
      void cargarSolicitudes();
    } else {
      void cargarContratos();
    }
  }, [
    strategy,
    canAccessAdopciones,
    router,
    tab,
    cargarSolicitudes,
    cargarContratos,
  ]);

  const selectedSolicitud = useMemo(
    () => solicitudes.find((s) => s.id === selectedId) ?? null,
    [solicitudes, selectedId],
  );

  const evaluacionActual = selectedSolicitud
    ? evaluacionesMap[selectedSolicitud.id]
    : undefined;

  const abrirPostularModal = async () => {
    setPostularOpen(true);
    setLoadingAnimales(true);
    try {
      const data = await apiFetch<AnimalAdopcionDTO[]>(
        `/animales?estado_actual=${EstadoAnimal.ListoParaAdopcion}`,
      );
      setAnimalesListos(data);
      setAnimalSeleccionadoId(data[0]?.id ?? '');
    } catch (err) {
      showError(err, 'No se pudieron cargar animales listos para adopción.');
    } finally {
      setLoadingAnimales(false);
    }
  };

  const handleCrearSolicitud = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!animalSeleccionadoId) return;
    setSubmitting(true);
    try {
      const creada = await apiFetch<{ id: string; codigo_solicitud: string }>(
        '/solicitudes-adopcion',
        {
          method: 'POST',
          body: { animal_id: animalSeleccionadoId },
        },
      );
      setPostularOpen(false);
      setFeedback({
        kind: 'success',
        title: `Postulación ${creada.codigo_solicitud} registrada. Completa el cuestionario de idoneidad.`,
      });
      await cargarSolicitudes();
      setSelectedId(creada.id);
    } catch (err) {
      showError(err, 'No se pudo registrar la solicitud de adopción.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnviarCuestionario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSolicitud) return;
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        tipo_vivienda: cuestionarioForm.tipo_vivienda,
        es_vivienda_propia: cuestionarioForm.es_vivienda_propia,
        autorizacion_arrendador: cuestionarioForm.es_vivienda_propia
          ? true
          : cuestionarioForm.autorizacion_arrendador,
        tiene_cerramiento: cuestionarioForm.tiene_cerramiento,
        hay_ninos_menores: cuestionarioForm.hay_ninos_menores,
        otras_mascotas_detalle:
          cuestionarioForm.otras_mascotas_detalle.trim() || undefined,
        horas_solo_al_dia: Number(cuestionarioForm.horas_solo_al_dia),
        presupuesto_mensual_estimado: Number(
          cuestionarioForm.presupuesto_mensual_estimado,
        ),
      };
      if (canEvaluateAdoptions) {
        payload.perfil_evaluacion = cuestionarioForm.perfil_evaluacion;
      }

      const resp = await apiFetch<CuestionarioResponse>(
        `/solicitudes-adopcion/${selectedSolicitud.id}/cuestionario`,
        { method: 'POST', body: payload },
      );

      setEvaluacionesMap((prev) => ({
        ...prev,
        [selectedSolicitud.id]: resp.evaluacion,
      }));
      setFeedback({
        kind: resp.evaluacion.compatible ? 'success' : 'error',
        title: resp.evaluacion.compatible
          ? `Cuestionario evaluado: ${resp.evaluacion.puntaje_idoneidad}/100 pts (Apto para visita domiciliaria).`
          : `Solicitud rechazada por RN-03 (${resp.evaluacion.puntaje_idoneidad}/100 pts).`,
        details: resp.evaluacion.incompatibilidades,
      });
      await cargarSolicitudes();
    } catch (err) {
      showError(err, 'No se pudo enviar el cuestionario de evaluación.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegistrarVisita = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSolicitud) return;
    setSubmitting(true);
    try {
      await apiFetch(
        `/solicitudes-adopcion/${selectedSolicitud.id}/visita-domiciliaria`,
        {
          method: 'POST',
          body: {
            resultado_visita: visitaForm.resultado_visita,
            fecha_programada: visitaForm.fecha_programada,
            fecha_realizada: visitaForm.fecha_realizada || undefined,
            hallazgos_entorno: visitaForm.hallazgos_entorno.trim() || undefined,
            evidencia_fotografica_url:
              visitaForm.evidencia_fotografica_url.trim() || undefined,
          },
        },
      );
      setFeedback({
        kind: 'success',
        title: `Visita domiciliaria registrada con resultado: ${visitaForm.resultado_visita}.`,
      });
      await cargarSolicitudes();
    } catch (err) {
      showError(err, 'No se pudo registrar la visita domiciliaria.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAprobarExclusivamente = async () => {
    if (!selectedSolicitud) return;
    setSubmitting(true);
    try {
      const resp = await apiFetch<AprobarResponse>(
        `/solicitudes-adopcion/${selectedSolicitud.id}/aprobar`,
        { method: 'POST' },
      );
      setFeedback({
        kind: 'success',
        title: `Solicitud ${selectedSolicitud.codigo_solicitud} aprobada (RN-04). Otras solicitudes canceladas automáticamente: ${resp.solicitudes_canceladas_count}.`,
      });
      await cargarSolicitudes();
    } catch (err) {
      showError(err, 'No se pudo aprobar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetirarSolicitud = async () => {
    if (!selectedSolicitud) return;
    setSubmitting(true);
    try {
      await apiFetch(`/solicitudes-adopcion/${selectedSolicitud.id}/retirar`, {
        method: 'POST',
        body: { motivo: 'Retirada desde la plataforma por el solicitante/evaluador.' },
      });
      setFeedback({
        kind: 'info',
        title: `Solicitud ${selectedSolicitud.codigo_solicitud} retirada.`,
      });
      await cargarSolicitudes();
    } catch (err) {
      showError(err, 'No se pudo retirar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerarContrato = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSolicitud) return;
    setSubmitting(true);
    try {
      const resp = await apiFetch<GenerarContratoResponse>(
        `/solicitudes-adopcion/${selectedSolicitud.id}/contrato`,
        {
          method: 'POST',
          body: {
            tipo_calendario: contratoForm.tipo_calendario,
            fecha_entrega_animal: contratoForm.fecha_entrega_animal,
            clausulas_especiales:
              contratoForm.clausulas_especiales.trim() || undefined,
          },
        },
      );
      setContratoModalOpen(false);
      setFeedback({
        kind: 'success',
        title: `Contrato ${resp.contrato.numero_contrato} generado con código QR verificable y 3 hitos de seguimiento.`,
      });
      await cargarSolicitudes();
      setTab('contratos');
    } catch (err) {
      showError(err, 'No se pudo generar el contrato QR.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDescargarPdf = async (contrato: ContratoListadoDTO) => {
    try {
      await downloadContratoPdf(contrato.id, contrato.numero_contrato);
    } catch (err) {
      showError(err, 'No se pudo descargar el PDF del contrato.');
    }
  };

  // Checklist helpers
  const step1Done = Boolean(
    selectedSolicitud &&
      selectedSolicitud.puntaje_idoneidad !== null &&
      selectedSolicitud.estado_solicitud !== EstadoSolicitudAdopcion.Recibida,
  );
  const step2Done = Boolean(
    selectedSolicitud &&
      (selectedSolicitud.estado_solicitud ===
        EstadoSolicitudAdopcion.VisitaProgramada ||
        selectedSolicitud.estado_solicitud === EstadoSolicitudAdopcion.Aprobada ||
        selectedSolicitud.estado_solicitud ===
          EstadoSolicitudAdopcion.ContratoFirmado),
  );
  const step3Done = Boolean(
    selectedSolicitud &&
      (selectedSolicitud.estado_solicitud === EstadoSolicitudAdopcion.Aprobada ||
        selectedSolicitud.estado_solicitud ===
          EstadoSolicitudAdopcion.ContratoFirmado),
  );

  if (!user || !strategy || !canAccessAdopciones) {
    return <LoadingState label="Redirigiendo a tu módulo asignado..." />;
  }

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Evaluación de Adopción y Contrato QR
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Scoring ponderado (RN-03), exclusividad de aprobación (RN-04) y verificación pública sin PII (RNF-02).
          </p>
        </div>
        {isPostulante && tab === 'solicitudes' && (
          <button
            type="button"
            onClick={() => void abrirPostularModal()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Postular a un animal
          </button>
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-2">
        <button
          type="button"
          onClick={() => setTab('solicitudes')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'solicitudes'
              ? 'bg-[#0D9488] text-white'
              : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="h-4 w-4" />
          Solicitudes
        </button>
        <button
          type="button"
          onClick={() => setTab('contratos')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'contratos'
              ? 'bg-[#0D9488] text-white'
              : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
          }`}
        >
          <QrCode className="h-4 w-4" />
          Contratos y QR
        </button>
      </div>

      {/* TAB 1: SOLICITUDES (PANEL DUAL) */}
      {tab === 'solicitudes' && (
        <>
          {loadingSolicitudes ? (
            <LoadingState label="Cargando solicitudes de adopción..." />
          ) : solicitudes.length === 0 ? (
            <EmptyState
              title="No existen solicitudes de adopción"
              description={
                isPostulante
                  ? 'Explora los animales con alta médica y postula con el botón "+ Postular a un animal".'
                  : 'Aún no se han registrado postulaciones de adopción.'
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Lista izquierda / arriba en móvil */}
              <div className="lg:col-span-4 space-y-2.5">
                {solicitudes.map((sol) => {
                  const active = sol.id === selectedId;
                  return (
                    <button
                      key={sol.id}
                      type="button"
                      onClick={() => setSelectedId(sol.id)}
                      className={`w-full text-left rounded-2xl border p-4 transition-all ${
                        active
                          ? 'border-[#0D9488] bg-teal-50/40 ring-2 ring-teal-100'
                          : 'border-[#E2E8F0] bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0D9488]">
                          {sol.codigo_solicitud}
                        </span>
                        <StatusBadge status={sol.estado_solicitud} />
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-slate-900">
                        {sol.nombre_temporal}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({sol.codigo_unico_animal})
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-600">
                        Postulante: {sol.postulante_nombre_completo}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{formatDateShort(sol.fecha_postulacion)}</span>
                        <span className="font-semibold text-slate-700">
                          {sol.puntaje_idoneidad !== null
                            ? `${sol.puntaje_idoneidad}/100 pts`
                            : 'Sin puntaje'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Panel de evaluación derecha */}
              <div className="lg:col-span-8 space-y-4">
                {selectedSolicitud && (
                  <>
                    {/* Cabecera + ScoreGauge + Checklist */}
                    <div className="card-surface p-5 space-y-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-4">
                          <ScoreGauge
                            score={selectedSolicitud.puntaje_idoneidad ?? 0}
                            threshold={70}
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#0D9488]">
                                {selectedSolicitud.codigo_solicitud}
                              </span>
                              <StatusBadge
                                status={selectedSolicitud.estado_solicitud}
                              />
                            </div>
                            <h2 className="text-base font-bold text-slate-900">
                              {selectedSolicitud.nombre_temporal} ·{' '}
                              {selectedSolicitud.codigo_unico_animal}
                            </h2>
                            <p className="text-xs text-slate-600">
                              Postulante:{' '}
                              <strong>
                                {selectedSolicitud.postulante_nombre_completo}
                              </strong>
                            </p>
                            <p className="text-[11px] text-slate-500">
                              CI: {selectedSolicitud.ci_documento} · Dir:{' '}
                              {selectedSolicitud.direccion_domicilio}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {canRetirar &&
                            ESTADOS_RETIRABLES.has(
                              selectedSolicitud.estado_solicitud,
                            ) && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleRetirarSolicitud()}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-[#EF4444]"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Retirar solicitud
                              </button>
                            )}
                          {canEvaluateAdoptions &&
                            selectedSolicitud.estado_solicitud ===
                              EstadoSolicitudAdopcion.VisitaProgramada && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleAprobarExclusivamente()}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
                              >
                                <Award className="h-3.5 w-3.5" />
                                Aprobar Exclusivamente (RN-04)
                              </button>
                            )}
                          {canEvaluateAdoptions &&
                            selectedSolicitud.estado_solicitud ===
                              EstadoSolicitudAdopcion.Aprobada && (
                              <button
                                type="button"
                                onClick={() => setContratoModalOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                              >
                                <FileCheck2 className="h-3.5 w-3.5" />
                                Generar Contrato QR
                              </button>
                            )}
                        </div>
                      </div>

                      {selectedSolicitud.motivo_rechazo && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                          <strong>Motivo / Observación:</strong>{' '}
                          {selectedSolicitud.motivo_rechazo}
                        </div>
                      )}

                      {/* Checklist visual 3 pasos */}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {[
                          {
                            label: '1. Cuestionario (RN-03)',
                            done: step1Done,
                          },
                          {
                            label: '2. Visita Domiciliaria',
                            done: step2Done,
                          },
                          {
                            label: '3. Aprobar (RN-04)',
                            done: step3Done,
                          },
                        ].map((step) => (
                          <div
                            key={step.label}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                              step.done
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-600'
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                step.done
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              <Check className="h-3 w-3" />
                            </span>
                            <span className="truncate">{step.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Resultado desglose_puntaje e incompatibilidades */}
                    {evaluacionActual && (
                      <div className="card-surface p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900">
                            Desglose del Scoring Strategy
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              evaluacionActual.compatible
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-red-50 text-[#EF4444] border border-red-200'
                            }`}
                          >
                            {evaluacionActual.compatible
                              ? 'Compatible'
                              : 'Incompatible'}
                          </span>
                        </div>

                        {evaluacionActual.incompatibilidades.length > 0 && (
                          <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-1">
                            <p className="text-xs font-bold text-[#EF4444] flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Incompatibilidades detectadas (Reglas Duras RN-03)
                            </p>
                            <ul className="list-disc pl-5 text-xs text-red-800 space-y-0.5">
                              {evaluacionActual.incompatibilidades.map((inc) => (
                                <li key={inc}>{inc}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {evaluacionActual.desglose_puntaje && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {evaluacionActual.desglose_puntaje.map((c) => {
                              const ok = c.puntaje >= Math.ceil(c.pesoMaximo * 0.6);
                              return (
                                <div
                                  key={c.clave}
                                  className={`rounded-xl border p-3 text-xs ${
                                    ok
                                      ? 'border-emerald-200 bg-emerald-50/50'
                                      : 'border-red-200 bg-red-50/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-semibold">
                                    <span className="capitalize text-slate-800">
                                      {c.clave.replace(/_/g, ' ')}
                                    </span>
                                    <span
                                      className={
                                        ok
                                          ? 'text-emerald-700'
                                          : 'text-[#EF4444]'
                                      }
                                    >
                                      {c.puntaje} / {c.pesoMaximo} pts
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-600">
                                    {c.detalle}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Formulario Cuestionario */}
                    {(selectedSolicitud.estado_solicitud ===
                      EstadoSolicitudAdopcion.Recibida ||
                      selectedSolicitud.estado_solicitud ===
                        EstadoSolicitudAdopcion.EnEvaluacionCuestionario) &&
                      (isPostulante || canEvaluateAdoptions) && (
                        <form
                          onSubmit={handleEnviarCuestionario}
                          className="card-surface p-5 space-y-4"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <h3 className="text-sm font-bold text-slate-900">
                                Cuestionario de Idoneidad (RN-03)
                              </h3>
                              <p className="text-xs text-slate-500">
                                Evalúa vivienda, tiempo, presupuesto y convivencia con reglas duras.
                              </p>
                            </div>
                            {canEvaluateAdoptions && (
                              <div className="flex items-center gap-2">
                                <label
                                  htmlFor="perfil-strategy"
                                  className="text-xs font-medium text-slate-600"
                                >
                                  Perfil Strategy:
                                </label>
                                <select
                                  id="perfil-strategy"
                                  value={cuestionarioForm.perfil_evaluacion}
                                  onChange={(e) =>
                                    setCuestionarioForm((p) => ({
                                      ...p,
                                      perfil_evaluacion: e.target
                                        .value as PerfilEvaluacionAdopcion,
                                    }))
                                  }
                                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                                >
                                  <option value={PerfilEvaluacionAdopcion.Estandar}>
                                    Estandar
                                  </option>
                                  <option
                                    value={PerfilEvaluacionAdopcion.AltaEnergia}
                                  >
                                    AltaEnergia
                                  </option>
                                </select>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Tipo de vivienda
                              </label>
                              <select
                                value={cuestionarioForm.tipo_vivienda}
                                onChange={(e) =>
                                  setCuestionarioForm((p) => ({
                                    ...p,
                                    tipo_vivienda: e.target.value as TipoVivienda,
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                              >
                                {Object.values(TipoVivienda).map((tv) => (
                                  <option key={tv} value={tv}>
                                    {tv}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Horas solo al día (0–24)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={24}
                                required
                                value={cuestionarioForm.horas_solo_al_dia}
                                onChange={(e) =>
                                  setCuestionarioForm((p) => ({
                                    ...p,
                                    horas_solo_al_dia: Number(e.target.value),
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Presupuesto mensual (Bs)
                              </label>
                              <input
                                type="number"
                                min={0}
                                required
                                value={
                                  cuestionarioForm.presupuesto_mensual_estimado
                                }
                                onChange={(e) =>
                                  setCuestionarioForm((p) => ({
                                    ...p,
                                    presupuesto_mensual_estimado: Number(
                                      e.target.value,
                                    ),
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                            <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cuestionarioForm.es_vivienda_propia}
                                onChange={(e) =>
                                  setCuestionarioForm((p) => ({
                                    ...p,
                                    es_vivienda_propia: e.target.checked,
                                  }))
                                }
                                className="accent-[#0D9488]"
                              />
                              <span>Es vivienda propia</span>
                            </label>
                            {!cuestionarioForm.es_vivienda_propia && (
                              <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={
                                    cuestionarioForm.autorizacion_arrendador
                                  }
                                  onChange={(e) =>
                                    setCuestionarioForm((p) => ({
                                      ...p,
                                      autorizacion_arrendador: e.target.checked,
                                    }))
                                  }
                                  className="accent-[#0D9488]"
                                />
                                <span>Tiene autorización del arrendador</span>
                              </label>
                            )}
                            <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cuestionarioForm.tiene_cerramiento}
                                onChange={(e) =>
                                  setCuestionarioForm((p) => ({
                                    ...p,
                                    tiene_cerramiento: e.target.checked,
                                  }))
                                }
                                className="accent-[#0D9488]"
                              />
                              <span>Cuenta con cerramiento perimetral</span>
                            </label>
                            <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cuestionarioForm.hay_ninos_menores}
                                onChange={(e) =>
                                  setCuestionarioForm((p) => ({
                                    ...p,
                                    hay_ninos_menores: e.target.checked,
                                  }))
                                }
                                className="accent-[#0D9488]"
                              />
                              <span>Hay niños menores en el hogar</span>
                            </label>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Otras mascotas en el domicilio (opcional)
                            </label>
                            <input
                              type="text"
                              value={cuestionarioForm.otras_mascotas_detalle}
                              onChange={(e) =>
                                setCuestionarioForm((p) => ({
                                  ...p,
                                  otras_mascotas_detalle: e.target.value,
                                }))
                              }
                              placeholder="Ej. Ninguna, o 1 perro mediano vacunado"
                              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                            />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={submitting}
                              className="w-full sm:w-auto rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
                            >
                              Enviar y calcular idoneidad
                            </button>
                          </div>
                        </form>
                      )}

                    {/* Formulario Visita Domiciliaria (solo canEvaluateAdoptions) */}
                    {canEvaluateAdoptions &&
                      (selectedSolicitud.estado_solicitud ===
                        EstadoSolicitudAdopcion.EnEvaluacionCuestionario ||
                        selectedSolicitud.estado_solicitud ===
                          EstadoSolicitudAdopcion.VisitaProgramada) && (
                        <form
                          onSubmit={handleRegistrarVisita}
                          className="card-surface p-5 space-y-4"
                        >
                          <div className="flex items-center gap-2">
                            <Home className="h-4 w-4 text-[#0D9488]" />
                            <h3 className="text-sm font-bold text-slate-900">
                              Visita Domiciliaria Previa (RF-11)
                            </h3>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Resultado
                              </label>
                              <select
                                value={visitaForm.resultado_visita}
                                onChange={(e) =>
                                  setVisitaForm((p) => ({
                                    ...p,
                                    resultado_visita: e.target
                                      .value as ResultadoVisitaDomiciliaria,
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                              >
                                {Object.values(ResultadoVisitaDomiciliaria).map(
                                  (rv) => (
                                    <option key={rv} value={rv}>
                                      {rv}
                                    </option>
                                  ),
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Fecha programada
                              </label>
                              <input
                                type="date"
                                required
                                value={visitaForm.fecha_programada}
                                onChange={(e) =>
                                  setVisitaForm((p) => ({
                                    ...p,
                                    fecha_programada: e.target.value,
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Fecha realizada
                              </label>
                              <input
                                type="date"
                                value={visitaForm.fecha_realizada}
                                onChange={(e) =>
                                  setVisitaForm((p) => ({
                                    ...p,
                                    fecha_realizada: e.target.value,
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Hallazgos del entorno
                            </label>
                            <textarea
                              rows={2}
                              value={visitaForm.hallazgos_entorno}
                              onChange={(e) =>
                                setVisitaForm((p) => ({
                                  ...p,
                                  hallazgos_entorno: e.target.value,
                                }))
                              }
                              placeholder="Condiciones de cerramiento, espacio seguro, acuerdos familiares..."
                              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              URL evidencia fotográfica (opcional, https://)
                            </label>
                            <input
                              type="url"
                              value={visitaForm.evidencia_fotografica_url}
                              onChange={(e) =>
                                setVisitaForm((p) => ({
                                  ...p,
                                  evidencia_fotografica_url: e.target.value,
                                }))
                              }
                              placeholder="https://..."
                              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                            />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={submitting}
                              className="w-full sm:w-auto rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              Registrar visita domiciliaria
                            </button>
                          </div>
                        </form>
                      )}
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: CONTRATOS Y QR */}
      {tab === 'contratos' && (
        <>
          {loadingContratos ? (
            <LoadingState label="Cargando contratos de adopción..." />
          ) : contratos.length === 0 ? (
            <EmptyState
              title="No existen contratos emitidos"
              description="Cuando una solicitud aprobada genere su contrato QR aparecerá en este listado."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {contratos.map((ctr) => {
                const publicPath = `/verificar/${encodeURIComponent(ctr.hash_verificacion_qr)}`;
                const qrValue = originUrl ? `${originUrl}${publicPath}` : publicPath;

                return (
                  <div
                    key={ctr.id}
                    className="card-surface p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#0D9488]">
                          {ctr.numero_contrato}
                        </span>
                        <StatusBadge status={ctr.estado_contrato} />
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {ctr.nombre_temporal}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({ctr.codigo_unico_animal})
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        Adoptante: <strong>{ctr.adoptante_nombre_completo}</strong>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Entrega: {ctr.fecha_entrega_animal} · Solicitud:{' '}
                        {ctr.codigo_solicitud}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        CI: {ctr.ci_documento} · Dir: {ctr.direccion_domicilio}
                      </p>

                      <div className="flex flex-wrap gap-2 pt-2">
                        <Link
                          href={publicPath}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-3.5 w-3.5 text-[#0D9488]" />
                          Abrir verificación pública QR
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDescargarPdf(ctr)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Descargar PDF
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-1.5 shrink-0">
                      <QrCodePreview value={qrValue} size={132} />
                      <span className="text-[10px] font-mono text-slate-400">
                        SHA-256 · RNF-02
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* MODAL: POSTULAR A UN ANIMAL */}
      <Modal
        open={postularOpen}
        onClose={() => setPostularOpen(false)}
        title="Postular a un Animal en Adopción"
        subtitle="Solo se muestran animales con alta médica vigente (ListoParaAdopcion)."
      >
        {loadingAnimales ? (
          <LoadingState label="Cargando catálogo listo para adopción..." />
        ) : animalesListos.length === 0 ? (
          <p className="py-4 text-xs text-slate-600">
            Actualmente no hay animales en estado ListoParaAdopcion.
          </p>
        ) : (
          <form onSubmit={handleCrearSolicitud} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Animal disponible
              </label>
              <select
                required
                value={animalSeleccionadoId}
                onChange={(e) => setAnimalSeleccionadoId(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                {animalesListos.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.codigo_unico_animal} · {a.nombre_temporal} ({a.especie} ·{' '}
                    {a.raza_mestizaje} · {a.tamano})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setPostularOpen(false)}
                className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || !animalSeleccionadoId}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirmar postulación
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL: GENERAR CONTRATO QR */}
      <Modal
        open={contratoModalOpen}
        onClose={() => setContratoModalOpen(false)}
        title="Generar Contrato QR y Calendario"
        subtitle={
          selectedSolicitud
            ? `${selectedSolicitud.codigo_solicitud} · ${selectedSolicitud.nombre_temporal}`
            : undefined
        }
      >
        <form onSubmit={handleGenerarContrato} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Estrategia de Calendario de Seguimiento
            </label>
            <select
              value={contratoForm.tipo_calendario}
              onChange={(e) =>
                setContratoForm((p) => ({
                  ...p,
                  tipo_calendario: e.target.value as TipoCalendarioHitos,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            >
              <option value={TipoCalendarioHitos.Estandar30_90_180}>
                Estandar30_90_180 (Días 30, 90, 180)
              </option>
              <option value={TipoCalendarioHitos.IntensivoCachorro}>
                IntensivoCachorro (Días 15, 60, 120)
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fecha de entrega del animal
            </label>
            <input
              type="date"
              required
              value={contratoForm.fecha_entrega_animal}
              onChange={(e) =>
                setContratoForm((p) => ({
                  ...p,
                  fecha_entrega_animal: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cláusulas especiales (opcional)
            </label>
            <textarea
              rows={3}
              value={contratoForm.clausulas_especiales}
              onChange={(e) =>
                setContratoForm((p) => ({
                  ...p,
                  clausulas_especiales: e.target.value,
                }))
              }
              placeholder="Ej. Compromiso de esterilización diferida al cumplir 6 meses..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
            <p className="mt-1.5 text-[11px] text-amber-700">
              No incluyas cédula, dirección ni teléfono aquí: este texto se
              imprime literalmente en el PDF descargable.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setContratoModalOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Emitir Contrato QR
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
