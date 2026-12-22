'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  ClipboardPlus,
  FilterX,
  Home,
  MapPin,
  PawPrint,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import {
  EspecieAnimal,
  EstadoAnimal,
  EstadoAnimoAnimal,
  EstadoAsignacionHogar,
  EstadoHabilitacionHogar,
  EstadoSolicitudRelevo,
  MotivoRelevoHogar,
  NivelApetito,
  RolUsuario,
  TipoRankingHogar,
  TipoVivienda,
  ZONAS_SANTA_CRUZ,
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

interface HogarDTO {
  readonly id: string;
  readonly usuario_id: string;
  readonly nombre_completo: string;
  readonly ci_documento: string;
  readonly telefono_contacto: string;
  readonly zona_domicilio: string;
  readonly tipo_vivienda: TipoVivienda;
  readonly tiene_patio_cerrado: boolean;
  readonly estado_habilitacion: EstadoHabilitacionHogar;
  readonly fecha_alta: string;
  readonly capacidad_id: string;
  readonly capacidad_maxima_total: number;
  readonly cupos_ocupados_actuales: number;
  readonly cupos_libres: number;
  readonly acepta_perros: boolean;
  readonly acepta_gatos: boolean;
  readonly acepta_cuarentena: boolean;
  readonly acepta_cachorros: boolean;
  readonly version: number;
}

interface AsignacionHogarDTO {
  readonly id: string;
  readonly animal_id: string;
  readonly animal_codigo: string;
  readonly animal_nombre: string;
  readonly animal_especie: EspecieAnimal;
  readonly voluntario_hogar_id: string;
  readonly voluntario_usuario_id: string;
  readonly voluntario_nombre: string;
  readonly zona_domicilio: string;
  readonly fecha_inicio: string;
  readonly fecha_fin_estimada: string | null;
  readonly fecha_fin_real: string | null;
  readonly estado_asignacion: EstadoAsignacionHogar;
  readonly notas_entrega: string | null;
  readonly version: number;
}

interface BitacoraEntradaDTO {
  readonly id: string;
  readonly asignacion_id: string;
  readonly fecha_registro: string;
  readonly estado_animo: EstadoAnimoAnimal;
  readonly apetito: NivelApetito;
  readonly observacion_diaria: string;
  readonly evidencia_foto_url: string | null;
}

interface RelevoHogarDTO {
  readonly id: string;
  readonly asignacion_actual_id: string;
  readonly animal_id: string;
  readonly animal_codigo: string;
  readonly animal_nombre: string;
  readonly voluntario_hogar_id: string;
  readonly voluntario_usuario_id: string;
  readonly voluntario_nombre: string;
  readonly fecha_solicitud: string;
  readonly fecha_limite_relevo: string;
  readonly motivo_relevo: MotivoRelevoHogar;
  readonly detalle_motivo: string;
  readonly estado_solicitud: EstadoSolicitudRelevo;
  readonly nueva_asignacion_id: string | null;
}

interface AnimalSimpleDTO {
  readonly id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly especie: EspecieAnimal;
  readonly estado_actual: EstadoAnimal;
}

interface UsuarioSimpleDTO {
  readonly id: string;
  readonly nombre_completo: string;
  readonly email: string;
  readonly rol: RolUsuario;
  readonly activo: boolean;
}

interface HogaresElegiblesResponse {
  readonly animal_id: string;
  readonly estrategia_ranking: TipoRankingHogar;
  readonly hogares: HogarDTO[];
}

type TabHogares = 'red' | 'asignaciones' | 'relevos';

interface FeedbackState {
  readonly kind: 'error' | 'success' | 'info';
  readonly title: string;
  readonly details?: readonly string[];
}

function formatDateShort(raw: string | null | undefined): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('es-BO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function formatDateTimeShort(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('es-BO', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HogaresPage() {
  const { user } = useAuth();
  const router = useRouter();
  const strategy = useMemo(
    () => (user ? roleNavigationContext.forRole(user.rol) : null),
    [user],
  );
  const canAccessHogares = Boolean(strategy?.visibleNavIds.includes('hogares'));
  const canManageHogares = strategy?.canManageHogares ?? false;
  const canManageUsers = strategy?.canManageUsers ?? false;

  const [tab, setTab] = useState<TabHogares>(
    canManageHogares ? 'red' : 'asignaciones',
  );

  useEffect(() => {
    if (!canManageHogares && tab === 'red') {
      setTab('asignaciones');
    }
  }, [canManageHogares, tab]);

  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  // Filtros Red de Hogares
  const [soloConCupoLibre, setSoloConCupoLibre] = useState(false);
  const [aceptaCuarentena, setAceptaCuarentena] = useState(false);
  const [especieFiltro, setEspecieFiltro] = useState<EspecieAnimal | ''>('');
  const [estrategiaRanking, setEstrategiaRanking] = useState<TipoRankingHogar>(
    TipoRankingHogar.MayorCupoLibre,
  );

  // Datos
  const [hogares, setHogares] = useState<HogarDTO[]>([]);
  const [loadingHogares, setLoadingHogares] = useState(false);
  const [asignaciones, setAsignaciones] = useState<AsignacionHogarDTO[]>([]);
  const [estadoAsignacionFiltro, setEstadoAsignacionFiltro] = useState<string>('');
  const [loadingAsignaciones, setLoadingAsignaciones] = useState(false);
  const [relevos, setRelevos] = useState<RelevoHogarDTO[]>([]);
  const [loadingRelevos, setLoadingRelevos] = useState(false);
  const [animalesDisponibles, setAnimalesDisponibles] = useState<AnimalSimpleDTO[]>([]);
  const [voluntariosUsuarios, setVoluntariosUsuarios] = useState<UsuarioSimpleDTO[]>([]);

  // Modales Red de Hogares
  const [nuevoHogarOpen, setNuevoHogarOpen] = useState(false);
  const [nuevoHogarForm, setNuevoHogarForm] = useState({
    usuario_id: '',
    ci_documento: '',
    telefono_contacto: '',
    zona_domicilio: ZONAS_SANTA_CRUZ[0] as string,
    tipo_vivienda: TipoVivienda.Casa as TipoVivienda,
    tiene_patio_cerrado: true,
    capacidad_maxima_total: 2,
    acepta_perros: true,
    acepta_gatos: false,
    acepta_cuarentena: false,
    acepta_cachorros: true,
  });

  const [editarCapHogar, setEditarCapHogar] = useState<HogarDTO | null>(null);
  const [editarCapForm, setEditarCapForm] = useState({
    capacidad_maxima_total: 2,
    acepta_perros: true,
    acepta_gatos: false,
    acepta_cuarentena: false,
    acepta_cachorros: true,
    estado_habilitacion: EstadoHabilitacionHogar.Activo as EstadoHabilitacionHogar,
  });

  const [asignarHogar, setAsignarHogar] = useState<HogarDTO | null>(null);
  const [asignarForm, setAsignarForm] = useState({
    animal_id: '',
    fecha_fin_estimada: '',
    notas_entrega: '',
  });

  // Modales Asignaciones (Bitácora + Relevo)
  const [bitacoraAsig, setBitacoraAsig] = useState<AsignacionHogarDTO | null>(null);
  const [bitacoraEntries, setBitacoraEntries] = useState<BitacoraEntradaDTO[]>([]);
  const [loadingBitacora, setLoadingBitacora] = useState(false);
  const [bitacoraForm, setBitacoraForm] = useState({
    estado_animo: EstadoAnimoAnimal.Tranquilo as EstadoAnimoAnimal,
    apetito: NivelApetito.Normal as NivelApetito,
    observacion_diaria: '',
    evidencia_foto_url: '',
  });

  const [relevoAsig, setRelevoAsig] = useState<AsignacionHogarDTO | null>(null);
  const [relevoForm, setRelevoForm] = useState({
    fecha_limite_relevo: '',
    motivo_relevo: MotivoRelevoHogar.EmergenciaPersonal as MotivoRelevoHogar,
    detalle_motivo: '',
  });

  // Modal Reasignar Relevo
  const [reasignarRelevoTarget, setReasignarRelevoTarget] =
    useState<RelevoHogarDTO | null>(null);
  const [hogaresElegiblesRelevo, setHogaresElegiblesRelevo] = useState<HogarDTO[]>([]);
  const [loadingElegiblesRelevo, setLoadingElegiblesRelevo] = useState(false);
  const [reasignarForm, setReasignarForm] = useState({
    nuevo_voluntario_hogar_id: '',
    fecha_fin_estimada: '',
    notas_entrega: '',
  });

  const [submitting, setSubmitting] = useState(false);

  const showError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiClientError) {
      setFeedback({ kind: 'error', title: err.message, details: err.details });
    } else {
      setFeedback({ kind: 'error', title: fallback });
    }
  }, []);

  const cargarHogares = useCallback(async () => {
    if (!canAccessHogares || !canManageHogares) return;
    setLoadingHogares(true);
    try {
      const params = new URLSearchParams();
      if (soloConCupoLibre) params.set('soloConCupoLibre', 'true');
      if (aceptaCuarentena) params.set('aceptaCuarentena', 'true');
      if (especieFiltro) params.set('especie', especieFiltro);
      params.set('estrategiaRanking', estrategiaRanking);
      const data = await apiFetch<HogarDTO[]>(`/hogares?${params.toString()}`);
      setHogares(data);
    } catch (err) {
      showError(err, 'No se pudo cargar la red de hogares temporales.');
    } finally {
      setLoadingHogares(false);
    }
  }, [
    canAccessHogares,
    canManageHogares,
    soloConCupoLibre,
    aceptaCuarentena,
    especieFiltro,
    estrategiaRanking,
    showError,
  ]);

  const cargarAsignaciones = useCallback(async () => {
    if (!canAccessHogares) return;
    setLoadingAsignaciones(true);
    try {
      const params = new URLSearchParams();
      if (estadoAsignacionFiltro) {
        params.set('estado_asignacion', estadoAsignacionFiltro);
      }
      const query = params.toString();
      const data = await apiFetch<AsignacionHogarDTO[]>(
        `/asignaciones-hogar${query ? `?${query}` : ''}`,
      );
      setAsignaciones(data);
    } catch (err) {
      showError(err, 'No se pudieron cargar las asignaciones.');
    } finally {
      setLoadingAsignaciones(false);
    }
  }, [canAccessHogares, estadoAsignacionFiltro, showError]);

  const cargarRelevos = useCallback(async () => {
    if (!canAccessHogares) return;
    setLoadingRelevos(true);
    try {
      const data = await apiFetch<RelevoHogarDTO[]>('/relevos');
      setRelevos(data);
    } catch (err) {
      showError(err, 'No se pudieron cargar las solicitudes de relevo.');
    } finally {
      setLoadingRelevos(false);
    }
  }, [canAccessHogares, showError]);

  useEffect(() => {
    if (strategy && !canAccessHogares) {
      router.replace(strategy.defaultRoute);
      return;
    }
    if (!canAccessHogares) return;
    if (tab === 'red' && canManageHogares) {
      void cargarHogares();
    } else if (tab === 'asignaciones') {
      void cargarAsignaciones();
    } else if (tab === 'relevos') {
      void cargarRelevos();
    }
  }, [
    strategy,
    canAccessHogares,
    router,
    tab,
    canManageHogares,
    cargarHogares,
    cargarAsignaciones,
    cargarRelevos,
  ]);

  const limpiarFiltros = () => {
    setSoloConCupoLibre(false);
    setAceptaCuarentena(false);
    setEspecieFiltro('');
    setEstrategiaRanking(TipoRankingHogar.MayorCupoLibre);
  };

  const abrirNuevoHogarModal = async () => {
    setNuevoHogarOpen(true);
    if (canManageUsers && voluntariosUsuarios.length === 0) {
      try {
        const users = await apiFetch<UsuarioSimpleDTO[]>(
          `/usuarios?rol=${RolUsuario.VoluntarioHogarTemporal}&activo=true`,
        );
        setVoluntariosUsuarios(users);
        if (users.length > 0) {
          setNuevoHogarForm((prev) => ({
            ...prev,
            usuario_id: prev.usuario_id || users[0].id,
          }));
        }
      } catch {
        // Silencioso; puede ingresar usuario_id manualmente
      }
    }
  };

  const handleCrearHogar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/hogares', {
        method: 'POST',
        body: {
          ...nuevoHogarForm,
          capacidad_maxima_total: Number(nuevoHogarForm.capacidad_maxima_total),
        },
      });
      setNuevoHogarOpen(false);
      setFeedback({
        kind: 'success',
        title: 'Hogar temporal registrado en la red.',
      });
      await cargarHogares();
    } catch (err) {
      showError(err, 'No se pudo registrar el hogar temporal.');
    } finally {
      setSubmitting(false);
    }
  };

  const abrirEditarCapacidad = (hogar: HogarDTO) => {
    setEditarCapHogar(hogar);
    setEditarCapForm({
      capacidad_maxima_total: hogar.capacidad_maxima_total,
      acepta_perros: hogar.acepta_perros,
      acepta_gatos: hogar.acepta_gatos,
      acepta_cuarentena: hogar.acepta_cuarentena,
      acepta_cachorros: hogar.acepta_cachorros,
      estado_habilitacion: hogar.estado_habilitacion,
    });
  };

  const handleActualizarCapacidad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editarCapHogar) return;
    setSubmitting(true);
    try {
      await apiFetch(`/hogares/${editarCapHogar.id}/capacidad`, {
        method: 'PATCH',
        body: {
          ...editarCapForm,
          capacidad_maxima_total: Number(editarCapForm.capacidad_maxima_total),
          version_esperada: editarCapHogar.version,
        },
      });
      setEditarCapHogar(null);
      setFeedback({
        kind: 'success',
        title: 'Capacidad y configuración del hogar actualizadas.',
      });
      await cargarHogares();
    } catch (err) {
      showError(err, 'No se pudo actualizar la capacidad del hogar.');
    } finally {
      setSubmitting(false);
    }
  };

  const abrirAsignarAnimalModal = async (hogar: HogarDTO) => {
    setAsignarHogar(hogar);
    setAsignarForm({ animal_id: '', fecha_fin_estimada: '', notas_entrega: '' });
    try {
      const lista = await apiFetch<AnimalSimpleDTO[]>('/animales');
      const elegibles = lista.filter(
        (a) =>
          a.estado_actual !== EstadoAnimal.Adoptado &&
          a.estado_actual !== EstadoAnimal.CerradoExitoso,
      );
      setAnimalesDisponibles(elegibles);
      if (elegibles.length > 0) {
        setAsignarForm((prev) => ({ ...prev, animal_id: elegibles[0].id }));
      }
    } catch (err) {
      showError(err, 'No se pudo cargar la lista de animales.');
    }
  };

  const handleAsignarAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asignarHogar) return;
    setSubmitting(true);
    try {
      await apiFetch('/asignaciones-hogar', {
        method: 'POST',
        body: {
          animal_id: asignarForm.animal_id,
          voluntario_hogar_id: asignarHogar.id,
          fecha_fin_estimada: asignarForm.fecha_fin_estimada || undefined,
          notas_entrega: asignarForm.notas_entrega.trim() || undefined,
          version_esperada: asignarHogar.version,
        },
      });
      setAsignarHogar(null);
      setFeedback({
        kind: 'success',
        title: 'Animal asignado al hogar temporal con control de concurrencia.',
      });
      await cargarHogares();
    } catch (err) {
      showError(err, 'No se pudo asignar el animal al hogar temporal.');
    } finally {
      setSubmitting(false);
    }
  };

  const abrirBitacoraModal = async (asig: AsignacionHogarDTO) => {
    setBitacoraAsig(asig);
    setBitacoraEntries([]);
    setLoadingBitacora(true);
    try {
      const rows = await apiFetch<BitacoraEntradaDTO[]>(
        `/asignaciones-hogar/${asig.id}/bitacora`,
      );
      setBitacoraEntries(rows);
    } catch (err) {
      showError(err, 'No se pudo cargar la bitácora del hogar.');
    } finally {
      setLoadingBitacora(false);
    }
  };

  const handleRegistrarBitacora = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bitacoraAsig) return;
    setSubmitting(true);
    try {
      const created = await apiFetch<BitacoraEntradaDTO>(
        `/asignaciones-hogar/${bitacoraAsig.id}/bitacora`,
        {
          method: 'POST',
          body: {
            estado_animo: bitacoraForm.estado_animo,
            apetito: bitacoraForm.apetito,
            observacion_diaria: bitacoraForm.observacion_diaria.trim(),
            evidencia_foto_url: bitacoraForm.evidencia_foto_url.trim() || undefined,
          },
        },
      );
      setBitacoraEntries((prev) => [created, ...prev]);
      setBitacoraForm((prev) => ({
        ...prev,
        observacion_diaria: '',
        evidencia_foto_url: '',
      }));
      setFeedback({
        kind: 'success',
        title: 'Entrada de bitácora diaria registrada.',
      });
    } catch (err) {
      showError(err, 'No se pudo registrar la entrada en bitácora.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSolicitarRelevo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relevoAsig) return;
    setSubmitting(true);
    try {
      await apiFetch(`/asignaciones-hogar/${relevoAsig.id}/relevo`, {
        method: 'POST',
        body: {
          fecha_limite_relevo: relevoForm.fecha_limite_relevo,
          motivo_relevo: relevoForm.motivo_relevo,
          detalle_motivo: relevoForm.detalle_motivo.trim(),
        },
      });
      setRelevoAsig(null);
      setRelevoForm({
        fecha_limite_relevo: '',
        motivo_relevo: MotivoRelevoHogar.EmergenciaPersonal,
        detalle_motivo: '',
      });
      setFeedback({
        kind: 'success',
        title: 'Solicitud de relevo registrada para atención de coordinación.',
      });
    } catch (err) {
      showError(err, 'No se pudo solicitar el relevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalizarAsignacion = async (asig: AsignacionHogarDTO) => {
    setSubmitting(true);
    try {
      await apiFetch(`/asignaciones-hogar/${asig.id}/finalizar`, {
        method: 'POST',
      });
      setFeedback({
        kind: 'success',
        title: `Asignación de ${asig.animal_nombre} finalizada y cupo liberado.`,
      });
      await cargarAsignaciones();
    } catch (err) {
      showError(err, 'No se pudo finalizar la asignación.');
    } finally {
      setSubmitting(false);
    }
  };

  const abrirReasignarRelevo = async (relevo: RelevoHogarDTO) => {
    setReasignarRelevoTarget(relevo);
    setReasignarForm({
      nuevo_voluntario_hogar_id: '',
      fecha_fin_estimada: '',
      notas_entrega: '',
    });
    setLoadingElegiblesRelevo(true);
    try {
      const resp = await apiFetch<HogaresElegiblesResponse>(
        `/hogares/elegibles/${relevo.animal_id}?estrategiaRanking=${estrategiaRanking}`,
      );
      const candidatos = resp.hogares.filter(
        (h) => h.id !== relevo.voluntario_hogar_id,
      );
      setHogaresElegiblesRelevo(candidatos);
      if (candidatos.length > 0) {
        setReasignarForm((prev) => ({
          ...prev,
          nuevo_voluntario_hogar_id: candidatos[0].id,
        }));
      }
    } catch (err) {
      showError(err, 'No se pudieron consultar hogares elegibles para el relevo.');
    } finally {
      setLoadingElegiblesRelevo(false);
    }
  };

  const handleReasignarRelevo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasignarRelevoTarget) return;
    const hogarDestino = hogaresElegiblesRelevo.find(
      (h) => h.id === reasignarForm.nuevo_voluntario_hogar_id,
    );
    setSubmitting(true);
    try {
      await apiFetch(`/relevos/${reasignarRelevoTarget.id}/reasignar`, {
        method: 'POST',
        body: {
          nuevo_voluntario_hogar_id: reasignarForm.nuevo_voluntario_hogar_id,
          fecha_fin_estimada: reasignarForm.fecha_fin_estimada || undefined,
          notas_entrega: reasignarForm.notas_entrega.trim() || undefined,
          version_esperada: hogarDestino?.version,
        },
      });
      setReasignarRelevoTarget(null);
      setFeedback({
        kind: 'success',
        title: 'Relevo reasignado atómicamente con transferencia de cupo.',
      });
      await cargarRelevos();
    } catch (err) {
      showError(err, 'No se pudo completar la reasignación del relevo.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user || !strategy || !canAccessHogares) {
    return <LoadingState label="Redirigiendo a tu módulo asignado..." />;
  }

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Red de Hogares Temporales, Bitácora y Relevos
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Gestión de cupos con bloqueo optimista, cuidado diario y continuidad ante relevos.
          </p>
        </div>
        {canManageHogares && tab === 'red' && (
          <button
            type="button"
            onClick={() => void abrirNuevoHogarModal()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Nuevo Hogar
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
        {canManageHogares && (
          <button
            type="button"
            onClick={() => setTab('red')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === 'red'
                ? 'bg-[#0D9488] text-white'
                : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
            }`}
          >
            <Home className="h-4 w-4" />
            Red de Hogares
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('asignaciones')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'asignaciones'
              ? 'bg-[#0D9488] text-white'
              : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Asignaciones y Bitácora
        </button>
        <button
          type="button"
          onClick={() => setTab('relevos')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'relevos'
              ? 'bg-[#0D9488] text-white'
              : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
          }`}
        >
          <ArrowRightLeft className="h-4 w-4" />
          Relevos
        </button>
      </div>

      {/* TAB 1: RED DE HOGARES */}
      {tab === 'red' && canManageHogares && (
        <div className="space-y-4">
          <div className="card-surface p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSoloConCupoLibre((v) => !v)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  soloConCupoLibre
                    ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                    : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Solo con cupo libre
              </button>
              <button
                type="button"
                onClick={() => setAceptaCuarentena((v) => !v)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  aceptaCuarentena
                    ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                    : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Acepta cuarentena
              </button>
              <button
                type="button"
                onClick={() =>
                  setEspecieFiltro((v) =>
                    v === EspecieAnimal.Perro ? '' : EspecieAnimal.Perro,
                  )
                }
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  especieFiltro === EspecieAnimal.Perro
                    ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                    : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Perros
              </button>
              <button
                type="button"
                onClick={() =>
                  setEspecieFiltro((v) =>
                    v === EspecieAnimal.Gato ? '' : EspecieAnimal.Gato,
                  )
                }
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  especieFiltro === EspecieAnimal.Gato
                    ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                    : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Gatos
              </button>
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <FilterX className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="ranking-strategy"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Estrategia de Ranking:
              </label>
              <select
                id="ranking-strategy"
                value={estrategiaRanking}
                onChange={(e) =>
                  setEstrategiaRanking(e.target.value as TipoRankingHogar)
                }
                className="w-full sm:w-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#0D9488] focus:outline-none"
              >
                <option value={TipoRankingHogar.MayorCupoLibre}>
                  Mayor cupo libre
                </option>
                <option value={TipoRankingHogar.MismaZona}>Misma zona</option>
                <option value={TipoRankingHogar.PrioridadCuarentena}>
                  Prioridad cuarentena
                </option>
              </select>
            </div>
          </div>

          {loadingHogares ? (
            <LoadingState label="Cargando red de hogares..." />
          ) : hogares.length === 0 ? (
            <EmptyState
              title="Sin hogares con los criterios actuales"
              description="Ajusta los filtros o registra un nuevo hogar temporal habilitado."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {hogares.map((hogar) => {
                const pct =
                  hogar.capacidad_maxima_total > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (hogar.cupos_ocupados_actuales /
                            hogar.capacidad_maxima_total) *
                            100,
                        ),
                      )
                    : 100;
                const sinCupo = hogar.cupos_libres <= 0;

                return (
                  <div
                    key={hogar.id}
                    className="card-surface p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-bold text-slate-900">
                            {hogar.nombre_completo}
                          </h2>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                            <span className="truncate">
                              {hogar.zona_domicilio} · {hogar.tipo_vivienda}
                            </span>
                          </p>
                        </div>
                        <StatusBadge status={hogar.estado_habilitacion} />
                      </div>

                      {/* Barra de progreso de cupos */}
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">
                            {hogar.cupos_ocupados_actuales} de{' '}
                            {hogar.capacidad_maxima_total} cupos
                          </span>
                          <span
                            className={`font-semibold ${
                              sinCupo ? 'text-[#EF4444]' : 'text-[#0D9488]'
                            }`}
                          >
                            {hogar.cupos_libres} libres
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all ${
                              sinCupo
                                ? 'bg-[#EF4444]'
                                : pct >= 75
                                  ? 'bg-[#F59E0B]'
                                  : 'bg-[#0D9488]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {/* Badges de capacidades */}
                      <div className="flex flex-wrap gap-1.5">
                        {hogar.acepta_perros && (
                          <span className="rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                            Perros
                          </span>
                        )}
                        {hogar.acepta_gatos && (
                          <span className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                            Gatos
                          </span>
                        )}
                        {hogar.acepta_cuarentena && (
                          <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            Cuarentena
                          </span>
                        )}
                        {hogar.acepta_cachorros && (
                          <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                            Cachorros
                          </span>
                        )}
                        {hogar.tiene_patio_cerrado && (
                          <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                            Patio cerrado
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                        <span>CI: {hogar.ci_documento}</span>
                        <span>Tel: {hogar.telefono_contacto}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={() => abrirEditarCapacidad(hogar)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Editar capacidad
                      </button>
                      <button
                        type="button"
                        disabled={
                          sinCupo ||
                          hogar.estado_habilitacion !==
                            EstadoHabilitacionHogar.Activo
                        }
                        onClick={() => void abrirAsignarAnimalModal(hogar)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <PawPrint className="h-3.5 w-3.5" />
                        Asignar animal
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ASIGNACIONES Y BITÁCORA */}
      {tab === 'asignaciones' && (
        <div className="space-y-4">
          <div className="card-surface p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Filtrar por estado:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { value: '', label: 'Todas' },
                { value: EstadoAsignacionHogar.Activa, label: 'Activas' },
                { value: EstadoAsignacionHogar.Finalizada, label: 'Finalizadas' },
                { value: EstadoAsignacionHogar.Relevada, label: 'Relevadas' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setEstadoAsignacionFiltro(opt.value)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    estadoAsignacionFiltro === opt.value
                      ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                      : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {loadingAsignaciones ? (
            <LoadingState label="Cargando asignaciones de hogar temporal..." />
          ) : asignaciones.length === 0 ? (
            <EmptyState
              title="Sin asignaciones registradas"
              description="No hay asignaciones que coincidan con el filtro seleccionado."
            />
          ) : (
            <div className="space-y-3">
              {asignaciones.map((asig) => (
                <div
                  key={asig.id}
                  className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0D9488]">
                        {asig.animal_codigo}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {asig.animal_nombre}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {asig.animal_especie}
                      </span>
                      <StatusBadge status={asig.estado_asignacion} />
                    </div>
                    <p className="text-xs text-slate-600">
                      Hogar: <strong>{asig.voluntario_nombre}</strong> (
                      {asig.zona_domicilio})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Inicio: {formatDateShort(asig.fecha_inicio)}
                      {asig.fecha_fin_estimada
                        ? ` · Est. fin: ${formatDateShort(asig.fecha_fin_estimada)}`
                        : ''}
                      {asig.fecha_fin_real
                        ? ` · Fin real: ${formatDateShort(asig.fecha_fin_real)}`
                        : ''}
                    </p>
                    {asig.notas_entrega && (
                      <p className="text-xs text-slate-500 italic">
                        “{asig.notas_entrega}”
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void abrirBitacoraModal(asig)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#0D9488]" />
                      Bitácora
                    </button>
                    {asig.estado_asignacion === EstadoAsignacionHogar.Activa && (
                      <button
                        type="button"
                        onClick={() => setRelevoAsig(asig)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Solicitar relevo
                      </button>
                    )}
                    {canManageHogares &&
                      asig.estado_asignacion === EstadoAsignacionHogar.Activa && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleFinalizarAsignacion(asig)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Finalizar
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RELEVOS */}
      {tab === 'relevos' && (
        <div className="space-y-4">
          {loadingRelevos ? (
            <LoadingState label="Cargando solicitudes de relevo..." />
          ) : relevos.length === 0 ? (
            <EmptyState
              title="Sin solicitudes de relevo"
              description="Cuando un voluntario solicite un relevo de emergencia o fin de plazo aparecerá aquí."
            />
          ) : (
            <div className="space-y-3">
              {relevos.map((rel) => {
                const pendiente =
                  rel.estado_solicitud === EstadoSolicitudRelevo.Pendiente ||
                  rel.estado_solicitud === EstadoSolicitudRelevo.EnBusqueda;
                return (
                  <div
                    key={rel.id}
                    className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#0D9488]">
                          {rel.animal_codigo}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {rel.animal_nombre}
                        </span>
                        <StatusBadge status={rel.estado_solicitud} />
                      </div>
                      <p className="text-xs text-slate-600">
                        Voluntario actual: <strong>{rel.voluntario_nombre}</strong>{' '}
                        · Motivo: <strong>{rel.motivo_relevo}</strong>
                      </p>
                      <p className="text-xs text-slate-500">{rel.detalle_motivo}</p>
                      <p className="text-[11px] text-slate-500">
                        Solicitado: {formatDateShort(rel.fecha_solicitud)} · Fecha
                        límite: {formatDateShort(rel.fecha_limite_relevo)}
                      </p>
                    </div>
                    {canManageHogares && pendiente && (
                      <button
                        type="button"
                        onClick={() => void abrirReasignarRelevo(rel)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] shrink-0"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Reasignar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: NUEVO HOGAR */}
      <Modal
        open={nuevoHogarOpen}
        onClose={() => setNuevoHogarOpen(false)}
        title="Registrar Nuevo Hogar Temporal"
        subtitle="El usuario vinculado debe tener rol VoluntarioHogarTemporal activo."
      >
        <form onSubmit={handleCrearHogar} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {canManageUsers && voluntariosUsuarios.length > 0
                ? 'Usuario VoluntarioHogarTemporal'
                : 'ID del Usuario (UUID)'}
            </label>
            {canManageUsers && voluntariosUsuarios.length > 0 ? (
              <select
                required
                value={nuevoHogarForm.usuario_id}
                onChange={(e) =>
                  setNuevoHogarForm((p) => ({ ...p, usuario_id: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                <option value="">Selecciona un voluntario...</option>
                {voluntariosUsuarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre_completo} ({u.email})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                required
                value={nuevoHogarForm.usuario_id}
                onChange={(e) =>
                  setNuevoHogarForm((p) => ({ ...p, usuario_id: e.target.value }))
                }
                placeholder="UUID del usuario VoluntarioHogarTemporal"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cédula de Identidad
              </label>
              <input
                type="text"
                required
                value={nuevoHogarForm.ci_documento}
                onChange={(e) =>
                  setNuevoHogarForm((p) => ({ ...p, ci_documento: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Teléfono de contacto
              </label>
              <input
                type="text"
                required
                value={nuevoHogarForm.telefono_contacto}
                onChange={(e) =>
                  setNuevoHogarForm((p) => ({
                    ...p,
                    telefono_contacto: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Zona (Santa Cruz)
              </label>
              <select
                value={nuevoHogarForm.zona_domicilio}
                onChange={(e) =>
                  setNuevoHogarForm((p) => ({
                    ...p,
                    zona_domicilio: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                {ZONAS_SANTA_CRUZ.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de vivienda
              </label>
              <select
                value={nuevoHogarForm.tipo_vivienda}
                onChange={(e) =>
                  setNuevoHogarForm((p) => ({
                    ...p,
                    tipo_vivienda: e.target.value as TipoVivienda,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                {Object.values(TipoVivienda).map((tv) => (
                  <option key={tv} value={tv}>
                    {tv}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Capacidad máxima total (cupos)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              required
              value={nuevoHogarForm.capacidad_maxima_total}
              onChange={(e) =>
                setNuevoHogarForm((p) => ({
                  ...p,
                  capacidad_maxima_total: Number(e.target.value),
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
            {[
              { key: 'tiene_patio_cerrado', label: 'Patio cerrado' },
              { key: 'acepta_perros', label: 'Acepta perros' },
              { key: 'acepta_gatos', label: 'Acepta gatos' },
              { key: 'acepta_cuarentena', label: 'Acepta cuarentena' },
              { key: 'acepta_cachorros', label: 'Acepta cachorros' },
            ].map((item) => {
              const checked = Boolean(
                nuevoHogarForm[item.key as keyof typeof nuevoHogarForm],
              );
              return (
                <label
                  key={item.key}
                  className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setNuevoHogarForm((p) => ({
                        ...p,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="accent-[#0D9488]"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setNuevoHogarOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Registrar Hogar
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: EDITAR CAPACIDAD */}
      <Modal
        open={Boolean(editarCapHogar)}
        onClose={() => setEditarCapHogar(null)}
        title="Editar Capacidad del Hogar"
        subtitle={
          editarCapHogar
            ? `${editarCapHogar.nombre_completo} · Ocupados actuales: ${editarCapHogar.cupos_ocupados_actuales}`
            : undefined
        }
      >
        <form onSubmit={handleActualizarCapacidad} className="space-y-3.5 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Capacidad máxima
              </label>
              <input
                type="number"
                min={editarCapHogar?.cupos_ocupados_actuales ?? 1}
                max={100}
                required
                value={editarCapForm.capacidad_maxima_total}
                onChange={(e) =>
                  setEditarCapForm((p) => ({
                    ...p,
                    capacidad_maxima_total: Number(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estado de habilitación
              </label>
              <select
                value={editarCapForm.estado_habilitacion}
                onChange={(e) =>
                  setEditarCapForm((p) => ({
                    ...p,
                    estado_habilitacion: e.target
                      .value as EstadoHabilitacionHogar,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                {Object.values(EstadoHabilitacionHogar).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { key: 'acepta_perros', label: 'Acepta perros' },
              { key: 'acepta_gatos', label: 'Acepta gatos' },
              { key: 'acepta_cuarentena', label: 'Acepta cuarentena' },
              { key: 'acepta_cachorros', label: 'Acepta cachorros' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(
                    editarCapForm[item.key as keyof typeof editarCapForm],
                  )}
                  onChange={(e) =>
                    setEditarCapForm((p) => ({
                      ...p,
                      [item.key]: e.target.checked,
                    }))
                  }
                  className="accent-[#0D9488]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setEditarCapHogar(null)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Guardar cambios
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ASIGNAR ANIMAL */}
      <Modal
        open={Boolean(asignarHogar)}
        onClose={() => setAsignarHogar(null)}
        title="Asignar Animal a Hogar Temporal"
        subtitle={
          asignarHogar
            ? `${asignarHogar.nombre_completo} (${asignarHogar.cupos_libres} cupos libres)`
            : undefined
        }
      >
        <form onSubmit={handleAsignarAnimal} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Animal rescatado
            </label>
            <select
              required
              value={asignarForm.animal_id}
              onChange={(e) =>
                setAsignarForm((p) => ({ ...p, animal_id: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            >
              <option value="">Selecciona un animal...</option>
              {animalesDisponibles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.codigo_unico_animal} · {a.nombre_temporal} ({a.especie} ·{' '}
                  {a.estado_actual})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fecha estimada de fin (opcional)
            </label>
            <input
              type="date"
              value={asignarForm.fecha_fin_estimada}
              onChange={(e) =>
                setAsignarForm((p) => ({
                  ...p,
                  fecha_fin_estimada: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notas de entrega
            </label>
            <textarea
              rows={3}
              value={asignarForm.notas_entrega}
              onChange={(e) =>
                setAsignarForm((p) => ({ ...p, notas_entrega: e.target.value }))
              }
              placeholder="Indicaciones de alimentación, medicación o conducta..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setAsignarHogar(null)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !asignarForm.animal_id}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Confirmar asignación
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: BITÁCORA MÓVIL-FRIENDLY (CP-10) */}
      <Modal
        open={Boolean(bitacoraAsig)}
        onClose={() => setBitacoraAsig(null)}
        title={
          bitacoraAsig
            ? `Bitácora · ${bitacoraAsig.animal_nombre}`
            : 'Bitácora de cuidado'
        }
        subtitle={
          bitacoraAsig
            ? `${bitacoraAsig.animal_codigo} · ${bitacoraAsig.voluntario_nombre}`
            : undefined
        }
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          {bitacoraAsig?.estado_asignacion === EstadoAsignacionHogar.Activa && (
            <form
              onSubmit={handleRegistrarBitacora}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                <ClipboardPlus className="h-3.5 w-3.5 text-[#0D9488]" />
                Nuevo registro diario
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Estado de ánimo
                  </label>
                  <select
                    value={bitacoraForm.estado_animo}
                    onChange={(e) =>
                      setBitacoraForm((p) => ({
                        ...p,
                        estado_animo: e.target.value as EstadoAnimoAnimal,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  >
                    {Object.values(EstadoAnimoAnimal).map((ea) => (
                      <option key={ea} value={ea}>
                        {ea}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Apetito
                  </label>
                  <select
                    value={bitacoraForm.apetito}
                    onChange={(e) =>
                      setBitacoraForm((p) => ({
                        ...p,
                        apetito: e.target.value as NivelApetito,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  >
                    {Object.values(NivelApetito).map((ap) => (
                      <option key={ap} value={ap}>
                        {ap}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Observación diaria
                </label>
                <textarea
                  required
                  rows={2}
                  value={bitacoraForm.observacion_diaria}
                  onChange={(e) =>
                    setBitacoraForm((p) => ({
                      ...p,
                      observacion_diaria: e.target.value,
                    }))
                  }
                  placeholder="Comportamiento, alimentación, medicación..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  URL de foto (opcional, https://)
                </label>
                <input
                  type="url"
                  value={bitacoraForm.evidencia_foto_url}
                  onChange={(e) =>
                    setBitacoraForm((p) => ({
                      ...p,
                      evidencia_foto_url: e.target.value,
                    }))
                  }
                  placeholder="https://..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
                >
                  Guardar entrada
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {loadingBitacora ? (
              <LoadingState label="Cargando entradas..." />
            ) : bitacoraEntries.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Aún no existen entradas registradas para esta asignación.
              </p>
            ) : (
              bitacoraEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-md bg-teal-50 px-2 py-0.5 font-medium text-[#0D9488]">
                        Ánimo: {entry.estado_animo}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        Apetito: {entry.apetito}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTimeShort(entry.fecha_registro)}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed break-words">
                    {entry.observacion_diaria}
                  </p>
                  {isSafeHttpUrl(entry.evidencia_foto_url) && (
                    <a
                      href={entry.evidencia_foto_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-[11px] font-medium text-[#0D9488] underline break-all"
                    >
                      Ver evidencia fotográfica
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* MODAL: SOLICITAR RELEVO */}
      <Modal
        open={Boolean(relevoAsig)}
        onClose={() => setRelevoAsig(null)}
        title="Solicitar Relevo de Hogar"
        subtitle={
          relevoAsig
            ? `${relevoAsig.animal_codigo} · ${relevoAsig.animal_nombre}`
            : undefined
        }
      >
        <form onSubmit={handleSolicitarRelevo} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fecha límite para el relevo
            </label>
            <input
              type="date"
              required
              value={relevoForm.fecha_limite_relevo}
              onChange={(e) =>
                setRelevoForm((p) => ({
                  ...p,
                  fecha_limite_relevo: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Motivo del relevo
            </label>
            <select
              value={relevoForm.motivo_relevo}
              onChange={(e) =>
                setRelevoForm((p) => ({
                  ...p,
                  motivo_relevo: e.target.value as MotivoRelevoHogar,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            >
              {Object.values(MotivoRelevoHogar).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detalle del motivo
            </label>
            <textarea
              required
              rows={3}
              value={relevoForm.detalle_motivo}
              onChange={(e) =>
                setRelevoForm((p) => ({ ...p, detalle_motivo: e.target.value }))
              }
              placeholder="Explica las razones y disponibilidad para el traspaso..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setRelevoAsig(null)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
            >
              Enviar solicitud de relevo
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: REASIGNAR RELEVO */}
      <Modal
        open={Boolean(reasignarRelevoTarget)}
        onClose={() => setReasignarRelevoTarget(null)}
        title="Reasignar Relevo a Nuevo Hogar Elegible"
        subtitle={
          reasignarRelevoTarget
            ? `${reasignarRelevoTarget.animal_codigo} · ${reasignarRelevoTarget.animal_nombre}`
            : undefined
        }
      >
        {loadingElegiblesRelevo ? (
          <LoadingState label="Buscando hogares elegibles..." />
        ) : hogaresElegiblesRelevo.length === 0 ? (
          <p className="py-4 text-xs text-slate-600">
            No existen hogares temporales elegibles con cupo libre disponibles en
            este momento.
          </p>
        ) : (
          <form onSubmit={handleReasignarRelevo} className="space-y-3.5 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nuevo hogar elegible
              </label>
              <select
                required
                value={reasignarForm.nuevo_voluntario_hogar_id}
                onChange={(e) =>
                  setReasignarForm((p) => ({
                    ...p,
                    nuevo_voluntario_hogar_id: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                {hogaresElegiblesRelevo.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.nombre_completo} · {h.zona_domicilio} ({h.cupos_libres}{' '}
                    libres)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fecha estimada de fin (opcional)
              </label>
              <input
                type="date"
                value={reasignarForm.fecha_fin_estimada}
                onChange={(e) =>
                  setReasignarForm((p) => ({
                    ...p,
                    fecha_fin_estimada: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Notas de traspaso (opcional)
              </label>
              <textarea
                rows={2}
                value={reasignarForm.notas_entrega}
                onChange={(e) =>
                  setReasignarForm((p) => ({
                    ...p,
                    notas_entrega: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setReasignarRelevoTarget(null)}
                className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
              >
                Confirmar Reasignación
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
