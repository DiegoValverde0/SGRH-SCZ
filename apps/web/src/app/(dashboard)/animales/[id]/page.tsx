'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HeartPulse,
  History,
  Lock,
  PawPrint,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Unlock,
} from 'lucide-react';
import {
  createDefaultEsterilizacionPolicyContext,
  EspecieAnimal,
  EstadoAnimal,
  EstadoProcedimientoEsterilizacion,
  RolUsuario,
  SexoAnimal,
  TamanoAnimal,
  TipoRequisitoSanitario,
  TRANSICIONES_ANIMAL,
} from '@sgrh/domain';
import {
  FeedbackBanner,
  LoadingState,
  Modal,
  StatusBadge,
} from '@/components/UiPrimitives';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { resolveBadgeStyle } from '@/lib/strategies/badge.strategies';
import { roleNavigationContext } from '@/lib/strategies/nav.strategies';

interface FichaIdentificacionDTO {
  readonly id: string;
  readonly animal_id: string;
  readonly color_pelaje: string;
  readonly senas_particulares: string;
  readonly peso_ingreso_kg: string | null;
  readonly numero_microchip: string | null;
  readonly foto_principal_url: string;
  readonly observaciones_fisicas: string | null;
}

interface EvaluacionConductualDTO {
  readonly id: string;
  readonly animal_id: string;
  readonly nivel_energia: number;
  readonly apto_con_perros: boolean;
  readonly apto_con_gatos: boolean;
  readonly apto_con_ninos: boolean;
  readonly requiere_patio_cerrado: boolean;
  readonly observaciones_conducta: string | null;
  readonly fecha_evaluacion: string;
}

interface HistorialEstadoDTO {
  readonly id: string;
  readonly animal_id: string;
  readonly estado_anterior: EstadoAnimal | null;
  readonly estado_nuevo: EstadoAnimal;
  readonly fecha_cambio: string;
  readonly motivo_cambio?: string;
  readonly usuario_responsable_id?: string;
}

interface AnimalDetalleDTO {
  readonly id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly especie: EspecieAnimal;
  readonly raza_mestizaje: string;
  readonly sexo: SexoAnimal;
  readonly edad_estimada_meses: number;
  readonly tamano: TamanoAnimal;
  readonly estado_actual: EstadoAnimal;
  readonly version: number;
  readonly fecha_ingreso: string;
  readonly ficha_identificacion: FichaIdentificacionDTO | null;
  readonly evaluacion_conductual: EvaluacionConductualDTO | null;
  readonly historial_estado_animal: readonly HistorialEstadoDTO[];
}

interface RequisitoProtocoloDTO {
  readonly id: string;
  readonly especie: EspecieAnimal;
  readonly nombre_requisito: string;
  readonly tipo_requisito: TipoRequisitoSanitario;
  readonly edad_minima_meses: number;
  readonly es_obligatorio_adopcion: boolean;
  readonly orden_secuencia: number;
  readonly cumplido: boolean;
}

interface AplicacionVacunaDTO {
  readonly id: string;
  readonly protocolo_id: string;
  readonly veterinaria_id: string;
  readonly fecha_aplicacion: string;
  readonly fecha_proxima_dosis: string | null;
  readonly lote_producto: string | null;
  readonly observaciones: string | null;
}

interface RegistroEsterilizacionDTO {
  readonly id: string;
  readonly veterinaria_id: string;
  readonly estado_procedimiento: EstadoProcedimientoEsterilizacion;
  readonly fecha_cirugia: string | null;
  readonly motivo_exencion_temporal: string | null;
  readonly fecha_compromiso_diferido: string | null;
}

interface AltaMedicaDTO {
  readonly id: string;
  readonly codigo_certificado_sanitario: string;
  readonly fecha_emision: string;
  readonly vigente: boolean;
  readonly observaciones_finales: string | null;
}

interface ProtocoloSanitarioResponseDTO {
  readonly animal_id: string;
  readonly especie: EspecieAnimal;
  readonly edad_estimada_meses: number;
  readonly estado_actual: EstadoAnimal;
  readonly requisitos_aplicables: readonly RequisitoProtocoloDTO[];
  readonly obligatorios_no_quirurgicos: readonly RequisitoProtocoloDTO[];
  readonly aplicaciones: readonly AplicacionVacunaDTO[];
  readonly registro_esterilizacion: RegistroEsterilizacionDTO | null;
  readonly alta_medica: AltaMedicaDTO | null;
}

interface VeterinariaAliadaDTO {
  readonly id: string;
  readonly nombre_clinica: string;
  readonly nit_registro: string;
  readonly convenio_activo: boolean;
}

const STEPPER_ESTADOS: readonly EstadoAnimal[] = [
  EstadoAnimal.EnCuarentena,
  EstadoAnimal.EnTratamiento,
  EstadoAnimal.ListoParaAdopcion,
  EstadoAnimal.EnProcesoAdopcion,
  EstadoAnimal.Adoptado,
  EstadoAnimal.CerradoExitoso,
];

const esterilizacionPolicyContext = createDefaultEsterilizacionPolicyContext();

function toDateInputValue(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(isoOrDate);
  if (match) return match[1];
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-BO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function BooleanSwitch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
        checked
          ? 'border-[#0D9488] bg-teal-50/70 text-teal-900'
          : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-600'
      } disabled:opacity-60`}
    >
      <span>{label}</span>
      <span
        className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          checked ? 'bg-[#0D9488]' : 'bg-slate-300'
        }`}
      >
        <span
          className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

export default function AnimalDetallePage() {
  const params = useParams<{ id: string }>();
  const animalId = params?.id ?? '';
  const { user } = useAuth();
  const strategy = user ? roleNavigationContext.forRole(user.rol) : null;

  const canEditFicha = Boolean(
    strategy?.canCreateRescate || strategy?.canOperateClinical,
  );
  const canEditConducta = Boolean(
    strategy?.canCreateRescate || strategy?.canEvaluateAdoptions,
  );
  const canOperateClinical = Boolean(strategy?.canOperateClinical);
  const canTransitionFsm = Boolean(strategy?.canCreateRescate);
  const isPostulante = user?.rol === RolUsuario.PostulanteAdoptante;

  const [animal, setAnimal] = useState<AnimalDetalleDTO | null>(null);
  const [protocolo, setProtocolo] =
    useState<ProtocoloSanitarioResponseDTO | null>(null);
  const [veterinarias, setVeterinarias] = useState<VeterinariaAliadaDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{
    kind: 'error' | 'success' | 'info';
    title: string;
    details?: readonly string[];
  } | null>(null);

  // Ficha Biométrica form
  const [colorPelaje, setColorPelaje] = useState('');
  const [senasParticulares, setSenasParticulares] = useState('');
  const [fotoPrincipalUrl, setFotoPrincipalUrl] = useState('');
  const [pesoIngresoKg, setPesoIngresoKg] = useState('');
  const [numeroMicrochip, setNumeroMicrochip] = useState('');
  const [observacionesFisicas, setObservacionesFisicas] = useState('');
  const [savingFicha, setSavingFicha] = useState(false);

  // Evaluación Conductual form
  const [nivelEnergia, setNivelEnergia] = useState(3);
  const [aptoConPerros, setAptoConPerros] = useState(true);
  const [aptoConGatos, setAptoConGatos] = useState(false);
  const [aptoConNinos, setAptoConNinos] = useState(true);
  const [requierePatioCerrado, setRequierePatioCerrado] = useState(false);
  const [observacionesConducta, setObservacionesConducta] = useState('');
  const [savingConducta, setSavingConducta] = useState(false);

  // Vacuna form
  const [vacunaProtocoloId, setVacunaProtocoloId] = useState('');
  const [vacunaVetId, setVacunaVetId] = useState('');
  const [vacunaFecha, setVacunaFecha] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [vacunaProxima, setVacunaProxima] = useState('');
  const [vacunaLote, setVacunaLote] = useState('');
  const [vacunaObs, setVacunaObs] = useState('');
  const [savingVacuna, setSavingVacuna] = useState(false);

  // Esterilización form
  const [estVetId, setEstVetId] = useState('');
  const [estEstado, setEstEstado] =
    useState<EstadoProcedimientoEsterilizacion>(
      EstadoProcedimientoEsterilizacion.Realizada,
    );
  const [estFechaCirugia, setEstFechaCirugia] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [estMotivoExencion, setEstMotivoExencion] = useState('');
  const [estFechaCompromiso, setEstFechaCompromiso] = useState('');
  const [savingEst, setSavingEst] = useState(false);

  // Alta Médica & Revocación
  const [altaObs, setAltaObs] = useState('');
  const [savingAlta, setSavingAlta] = useState(false);
  const [revocarModalOpen, setRevocarModalOpen] = useState(false);
  const [revocarMotivo, setRevocarMotivo] = useState('');
  const [savingRevocar, setSavingRevocar] = useState(false);

  // Transición FSM Modal
  const [fsmModalOpen, setFsmModalOpen] = useState(false);
  const [fsmEstadoNuevo, setFsmEstadoNuevo] = useState<EstadoAnimal | ''>('');
  const [fsmMotivo, setFsmMotivo] = useState('');
  const [savingFsm, setSavingFsm] = useState(false);

  const cargarDatos = useCallback(async () => {
    if (!animalId) return;
    setLoading(true);
    try {
      const [animalData, protocoloData, vetsData] = await Promise.all([
        apiFetch<AnimalDetalleDTO>(`/animales/${animalId}`),
        apiFetch<ProtocoloSanitarioResponseDTO>(
          `/animales/${animalId}/protocolo-sanitario`,
        ),
        canOperateClinical
          ? apiFetch<VeterinariaAliadaDTO[]>('/veterinarias')
          : Promise.resolve([] as VeterinariaAliadaDTO[]),
      ]);

      setAnimal(animalData);
      setProtocolo(protocoloData);
      setVeterinarias(vetsData);

      // Sync Ficha form
      const ficha = animalData.ficha_identificacion;
      setColorPelaje(ficha?.color_pelaje ?? '');
      setSenasParticulares(ficha?.senas_particulares ?? '');
      setFotoPrincipalUrl(ficha?.foto_principal_url ?? '');
      setPesoIngresoKg(ficha?.peso_ingreso_kg ?? '');
      setNumeroMicrochip(ficha?.numero_microchip ?? '');
      setObservacionesFisicas(ficha?.observaciones_fisicas ?? '');

      // Sync Conducta form
      const cond = animalData.evaluacion_conductual;
      if (cond) {
        setNivelEnergia(cond.nivel_energia);
        setAptoConPerros(cond.apto_con_perros);
        setAptoConGatos(cond.apto_con_gatos);
        setAptoConNinos(cond.apto_con_ninos);
        setRequierePatioCerrado(cond.requiere_patio_cerrado);
        setObservacionesConducta(cond.observaciones_conducta ?? '');
      }

      // Sync Clinical defaults
      const nonSurgical = protocoloData.requisitos_aplicables.filter(
        (r) => r.tipo_requisito !== TipoRequisitoSanitario.Esterilizacion,
      );
      const firstPending =
        nonSurgical.find((r) => !r.cumplido) ?? nonSurgical[0];
      if (firstPending) {
        setVacunaProtocoloId((prev) => prev || firstPending.id);
      }

      const activeVet = vetsData.find((v) => v.convenio_activo) ?? vetsData[0];
      if (activeVet) {
        setVacunaVetId((prev) => prev || activeVet.id);
        setEstVetId((prev) => prev || activeVet.id);
      }

      if (protocoloData.registro_esterilizacion) {
        const reg = protocoloData.registro_esterilizacion;
        setEstVetId(reg.veterinaria_id);
        setEstEstado(reg.estado_procedimiento);
        setEstFechaCirugia(toDateInputValue(reg.fecha_cirugia));
        setEstMotivoExencion(reg.motivo_exencion_temporal ?? '');
        setEstFechaCompromiso(
          toDateInputValue(reg.fecha_compromiso_diferido),
        );
      }
    } catch (err) {
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo cargar el expediente del animal.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [animalId, canOperateClinical]);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const nonSurgicalProtocolos = useMemo(() => {
    if (!protocolo) return [];
    const list = protocolo.requisitos_aplicables.filter(
      (r) => r.tipo_requisito !== TipoRequisitoSanitario.Esterilizacion,
    );
    return list.length > 0 ? list : [...protocolo.requisitos_aplicables];
  }, [protocolo]);

  const aplicacionesPorProtocolo = useMemo(() => {
    const map = new Map<string, AplicacionVacunaDTO>();
    if (!protocolo) return map;
    for (const app of protocolo.aplicaciones) {
      if (!map.has(app.protocolo_id)) {
        map.set(app.protocolo_id, app);
      }
    }
    return map;
  }, [protocolo]);

  // Evaluación explícita del Candado Sanitario RN-01
  const candadoRn01 = useMemo(() => {
    if (!animal || !protocolo) {
      return { bloqueado: true, motivos: ['Cargando validación sanitaria...'] };
    }
    const motivos: string[] = [];

    if (animal.estado_actual !== EstadoAnimal.EnTratamiento) {
      motivos.push(
        `El animal debe estar en estado EnTratamiento para emitir el alta médica (estado actual: ${resolveBadgeStyle(animal.estado_actual).label}).`,
      );
    }

    const faltantes = protocolo.obligatorios_no_quirurgicos.filter(
      (req) => !req.cumplido,
    );
    if (faltantes.length > 0) {
      motivos.push(
        `Faltan requisitos obligatorios no quirúrgicos: ${faltantes
          .map((f) => f.nombre_requisito)
          .join(', ')}.`,
      );
    }

    if (!protocolo.registro_esterilizacion) {
      motivos.push(
        'Falta RegistroEsterilizacion obligatorio (RN-01): registra cirugía realizada o exención formal.',
      );
    } else {
      const estErrors = esterilizacionPolicyContext.validate(
        animal.edad_estimada_meses,
        protocolo.registro_esterilizacion,
      );
      motivos.push(...estErrors);
    }

    return {
      bloqueado: motivos.length > 0,
      motivos,
    };
  }, [animal, protocolo]);

  const validNextStates = useMemo(() => {
    if (!animal) return [];
    return TRANSICIONES_ANIMAL[animal.estado_actual] ?? [];
  }, [animal]);

  const handleSaveFicha = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFicha(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        color_pelaje: colorPelaje.trim(),
        senas_particulares: senasParticulares.trim(),
        foto_principal_url: fotoPrincipalUrl.trim(),
      };
      if (pesoIngresoKg.trim().length > 0) {
        const peso = Number(pesoIngresoKg);
        if (!Number.isFinite(peso) || peso <= 0) {
          setBanner({
            kind: 'error',
            title: 'El peso de ingreso debe ser un número mayor a 0.',
          });
          setSavingFicha(false);
          return;
        }
        payload.peso_ingreso_kg = peso;
      }
      if (numeroMicrochip.trim().length > 0) {
        payload.numero_microchip = numeroMicrochip.trim();
      }
      if (observacionesFisicas.trim().length > 0) {
        payload.observaciones_fisicas = observacionesFisicas.trim();
      }

      await apiFetch(`/animales/${animalId}/ficha`, {
        method: 'PUT',
        body: payload,
      });
      setBanner({
        kind: 'success',
        title: 'Ficha biométrica actualizada correctamente.',
      });
      await cargarDatos();
    } catch (err) {
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo guardar la ficha biométrica.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setSavingFicha(false);
    }
  };

  const handleSaveConducta = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConducta(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        nivel_energia: nivelEnergia,
        apto_con_perros: aptoConPerros,
        apto_con_gatos: aptoConGatos,
        apto_con_ninos: aptoConNinos,
        requiere_patio_cerrado: requierePatioCerrado,
      };
      if (observacionesConducta.trim().length > 0) {
        payload.observaciones_conducta = observacionesConducta.trim();
      }

      await apiFetch(`/animales/${animalId}/evaluacion-conductual`, {
        method: 'POST',
        body: payload,
      });
      setBanner({
        kind: 'success',
        title: 'Evaluación conductual registrada.',
      });
      await cargarDatos();
    } catch (err) {
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo registrar la evaluación conductual.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setSavingConducta(false);
    }
  };

  const handleRegistrarVacuna = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVacuna(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        protocolo_id: vacunaProtocoloId,
        veterinaria_id: vacunaVetId,
        fecha_aplicacion: vacunaFecha,
      };
      if (vacunaProxima.trim().length > 0) {
        payload.fecha_proxima_dosis = vacunaProxima;
      }
      if (vacunaLote.trim().length > 0) {
        payload.lote_producto = vacunaLote.trim();
      }
      if (vacunaObs.trim().length > 0) {
        payload.observaciones = vacunaObs.trim();
      }

      await apiFetch(`/animales/${animalId}/vacunas`, {
        method: 'POST',
        body: payload,
      });
      setVacunaLote('');
      setVacunaObs('');
      setVacunaProxima('');
      setBanner({
        kind: 'success',
        title: 'Aplicación sanitaria registrada en el checklist.',
      });
      await cargarDatos();
    } catch (err) {
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo registrar la aplicación sanitaria.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setSavingVacuna(false);
    }
  };

  const handleRegistrarEsterilizacion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEst(true);
    setBanner(null);
    try {
      const payload: Record<string, unknown> = {
        veterinaria_id: estVetId,
        estado_procedimiento: estEstado,
      };
      if (estEstado === EstadoProcedimientoEsterilizacion.Realizada) {
        payload.fecha_cirugia = estFechaCirugia;
      } else {
        payload.motivo_exencion_temporal = estMotivoExencion.trim();
        payload.fecha_compromiso_diferido = estFechaCompromiso;
      }

      await apiFetch(`/animales/${animalId}/esterilizacion`, {
        method: 'POST',
        body: payload,
      });
      setBanner({
        kind: 'success',
        title: `Registro de esterilización (${estEstado}) guardado.`,
      });
      await cargarDatos();
    } catch (err) {
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo guardar el registro de esterilización.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setSavingEst(false);
    }
  };

  const handleEmitirAltaMedica = async () => {
    if (candadoRn01.bloqueado) return;
    setSavingAlta(true);
    setBanner(null);
    try {
      const body =
        altaObs.trim().length > 0
          ? { observaciones_finales: altaObs.trim() }
          : {};
      const res = await apiFetch<{ alta_medica: AltaMedicaDTO }>(
        `/animales/${animalId}/alta-medica`,
        { method: 'POST', body },
      );
      setBanner({
        kind: 'success',
        title: `Alta médica emitida (${res.alta_medica.codigo_certificado_sanitario}). El animal pasó a ListoParaAdopcion.`,
      });
      setAltaObs('');
      await cargarDatos();
    } catch (err) {
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo emitir el alta médica.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setSavingAlta(false);
    }
  };

  const handleRevocarAltaMedica = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRevocar(true);
    setBanner(null);
    try {
      await apiFetch(`/animales/${animalId}/alta-medica/revocar`, {
        method: 'POST',
        body: { observaciones_finales: revocarMotivo.trim() },
      });
      setRevocarModalOpen(false);
      setRevocarMotivo('');
      setBanner({
        kind: 'info',
        title: 'Alta médica revocada.',
      });
      await cargarDatos();
    } catch (err) {
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo revocar el alta médica.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setSavingRevocar(false);
    }
  };

  const handleOpenFsmModal = () => {
    setFsmEstadoNuevo(validNextStates[0] ?? '');
    setFsmMotivo('');
    setFsmModalOpen(true);
  };

  const handleSubmitTransicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!animal || !fsmEstadoNuevo) return;
    setSavingFsm(true);
    setBanner(null);
    try {
      await apiFetch(`/animales/${animal.id}/transicion`, {
        method: 'POST',
        body: {
          estado_nuevo: fsmEstadoNuevo,
          motivo_cambio: fsmMotivo.trim(),
          version_esperada: animal.version,
        },
      });
      setFsmModalOpen(false);
      setBanner({
        kind: 'success',
        title: `Estado actualizado a ${resolveBadgeStyle(fsmEstadoNuevo).label}.`,
      });
      await cargarDatos();
    } catch (err) {
      setFsmModalOpen(false);
      setBanner({
        kind: 'error',
        title:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo realizar la transición FSM.',
        details: err instanceof ApiClientError ? err.details : undefined,
      });
    } finally {
      setSavingFsm(false);
    }
  };

  if (loading) {
    return <LoadingState label="Cargando expediente del animal..." />;
  }

  if (!animal || !protocolo) {
    return (
      <div className="space-y-4">
        <Link
          href="/animales"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0D9488] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al catálogo
        </Link>
        <FeedbackBanner
          kind="error"
          title={banner?.title ?? 'Expediente no encontrado.'}
          details={banner?.details}
        />
      </div>
    );
  }

  const activeStepIndex = STEPPER_ESTADOS.indexOf(animal.estado_actual);
  const altaVigente = Boolean(protocolo.alta_medica?.vigente);

  return (
    <div className="space-y-6">
      {/* Navegación superior y acciones */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link
            href="/animales"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al catálogo
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {animal.nombre_temporal}
            </h1>
            <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
              {animal.codigo_unico_animal}
            </span>
            <StatusBadge status={animal.estado_actual} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {animal.especie} · {animal.raza_mestizaje} · {animal.sexo} ·{' '}
            {animal.edad_estimada_meses} meses · Tamaño {animal.tamano} · Versión{' '}
            <code>v{animal.version}</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void cargarDatos()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Actualizar
          </button>
          {canTransitionFsm && validNextStates.length > 0 && (
            <button
              type="button"
              onClick={handleOpenFsmModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0F766E] transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              Cambiar estado FSM
            </button>
          )}
        </div>
      </div>

      {banner && (
        <FeedbackBanner
          kind={banner.kind}
          title={banner.title}
          details={banner.details}
          onClose={() => setBanner(null)}
        />
      )}

      {/* Stepper visual de 6 estados */}
      <section aria-label="Flujo de estados del animal" className="card-surface p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Ciclo de Vida del Expediente (FSM)
          </h2>
          {animal.estado_actual === EstadoAnimal.Reportado && (
            <StatusBadge status={EstadoAnimal.Reportado} />
          )}
        </div>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {STEPPER_ESTADOS.map((estado, idx) => {
            const isDone = activeStepIndex > idx;
            const isCurrent = activeStepIndex === idx;
            const label = resolveBadgeStyle(estado).label;
            return (
              <li
                key={estado}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                  isCurrent
                    ? 'border-[#0D9488] bg-teal-50 text-[#0D9488] ring-1 ring-[#0D9488]/20'
                    : isDone
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-400'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    isCurrent
                      ? 'bg-[#0D9488] text-white'
                      : isDone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isDone ? '✓' : idx + 1}
                </span>
                <span className="truncate">{label}</span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Fila: Ficha Biométrica + Evaluación Conductual */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Ficha Biométrica */}
        <section className="card-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PawPrint className="h-4 w-4 text-[#0D9488]" />
              <h2 className="text-base font-semibold text-slate-900">
                Ficha Biométrica (RF-02)
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                animal.ficha_identificacion
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {animal.ficha_identificacion ? 'Completa' : 'Pendiente'}
            </span>
          </div>

          {animal.ficha_identificacion?.foto_principal_url && (
            <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={animal.ficha_identificacion.foto_principal_url}
                alt={`Foto de ${animal.nombre_temporal}`}
                className="h-44 w-full object-cover"
              />
            </div>
          )}

          {canEditFicha ? (
            <form onSubmit={handleSaveFicha} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Color de pelaje *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={colorPelaje}
                    onChange={(e) => setColorPelaje(e.target.value)}
                    placeholder="Ej: Caramelo con pecho blanco"
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Peso ingreso (kg)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="999.99"
                    value={pesoIngresoKg}
                    onChange={(e) => setPesoIngresoKg(e.target.value)}
                    placeholder="Ej: 12.50"
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Señas particulares *
                </label>
                <textarea
                  required
                  rows={2}
                  value={senasParticulares}
                  onChange={(e) => setSenasParticulares(e.target.value)}
                  placeholder="Cicatrices, manchas, orejas..."
                  className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Foto principal URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={fotoPrincipalUrl}
                    onChange={(e) => setFotoPrincipalUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Nro. Microchip (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={64}
                    value={numeroMicrochip}
                    onChange={(e) => setNumeroMicrochip(e.target.value)}
                    placeholder="Ej: 900118000123456"
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Observaciones físicas
                </label>
                <input
                  type="text"
                  value={observacionesFisicas}
                  onChange={(e) => setObservacionesFisicas(e.target.value)}
                  placeholder="Estado general de piel, dientes, extremidades..."
                  className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                />
              </div>

              <button
                type="submit"
                disabled={savingFicha}
                className="w-full sm:w-auto rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
              >
                {savingFicha ? 'Guardando...' : 'Guardar Ficha Biométrica'}
              </button>
            </form>
          ) : animal.ficha_identificacion ? (
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <dt className="text-slate-400">Color de pelaje</dt>
                <dd className="font-medium text-slate-800">
                  {animal.ficha_identificacion.color_pelaje}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Peso de ingreso</dt>
                <dd className="font-medium text-slate-800">
                  {animal.ficha_identificacion.peso_ingreso_kg
                    ? `${animal.ficha_identificacion.peso_ingreso_kg} kg`
                    : 'No registrado'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-400">Señas particulares</dt>
                <dd className="font-medium text-slate-800">
                  {animal.ficha_identificacion.senas_particulares}
                </dd>
              </div>
              {animal.ficha_identificacion.numero_microchip && (
                <div>
                  <dt className="text-slate-400">Microchip</dt>
                  <dd className="font-mono font-medium text-slate-800">
                    {animal.ficha_identificacion.numero_microchip}
                  </dd>
                </div>
              )}
              {animal.ficha_identificacion.observaciones_fisicas && (
                <div className="sm:col-span-2">
                  <dt className="text-slate-400">Observaciones físicas</dt>
                  <dd className="font-medium text-slate-800">
                    {animal.ficha_identificacion.observaciones_fisicas}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="text-xs text-slate-500">
              Aún no se ha completado la ficha biométrica de este animal.
            </p>
          )}
        </section>

        {/* Evaluación Conductual */}
        <section className="card-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-4 w-4 text-[#0D9488]" />
              <h2 className="text-base font-semibold text-slate-900">
                Evaluación Conductual
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                animal.evaluacion_conductual
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {animal.evaluacion_conductual ? 'Registrada' : 'Pendiente'}
            </span>
          </div>

          <form onSubmit={handleSaveConducta} className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  Nivel de energía (1 = Muy tranquilo · 5 = Muy activo)
                </span>
                <span className="font-bold text-[#0D9488]">
                  {nivelEnergia} / 5
                </span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    disabled={!canEditConducta}
                    onClick={() => setNivelEnergia(lvl)}
                    className={`rounded-xl border py-2 text-xs font-bold transition-colors ${
                      nivelEnergia === lvl
                        ? 'border-[#0D9488] bg-[#0D9488] text-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 hover:bg-slate-100'
                    } disabled:opacity-70`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <BooleanSwitch
                label="Apto con otros perros"
                checked={aptoConPerros}
                disabled={!canEditConducta}
                onChange={setAptoConPerros}
              />
              <BooleanSwitch
                label="Apto con gatos"
                checked={aptoConGatos}
                disabled={!canEditConducta}
                onChange={setAptoConGatos}
              />
              <BooleanSwitch
                label="Apto con niños"
                checked={aptoConNinos}
                disabled={!canEditConducta}
                onChange={setAptoConNinos}
              />
              <BooleanSwitch
                label="Requiere patio cerrado"
                checked={requierePatioCerrado}
                disabled={!canEditConducta}
                onChange={setRequierePatioCerrado}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Observaciones de conducta
              </label>
              <textarea
                rows={2}
                disabled={!canEditConducta}
                value={observacionesConducta}
                onChange={(e) => setObservacionesConducta(e.target.value)}
                placeholder="Sociabilidad, miedos, adaptación a correa..."
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100 disabled:bg-[#F8FAFC]"
              />
            </div>

            {animal.evaluacion_conductual && (
              <p className="text-[11px] text-slate-400">
                Última evaluación:{' '}
                {formatDateTime(animal.evaluacion_conductual.fecha_evaluacion)}
              </p>
            )}

            {canEditConducta && (
              <button
                type="submit"
                disabled={savingConducta}
                className="w-full sm:w-auto rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
              >
                {savingConducta
                  ? 'Registrando...'
                  : 'Registrar Evaluación Conductual'}
              </button>
            )}
          </form>
        </section>
      </div>

      {/* Checklist Sanitario y Candado RN-01 */}
      <section className="card-surface p-5 space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-[#0D9488]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Checklist Sanitario y Candado RN-01
              </h2>
              <p className="text-xs text-slate-500">
                Protocolo por especie ({animal.especie}, {animal.edad_estimada_meses}{' '}
                meses) y habilitación médica para adopción.
              </p>
            </div>
          </div>

          {altaVigente && protocolo.alta_medica ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Alta Vigente: {protocolo.alta_medica.codigo_certificado_sanitario}
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              <Lock className="h-3.5 w-3.5 text-[#F59E0B]" />
              Sin Alta Médica Vigente
            </div>
          )}
        </div>

        {/* Lista de requisitos del protocolo */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {protocolo.requisitos_aplicables.map((req) => {
            const isEsterilizacionItem =
              req.tipo_requisito === TipoRequisitoSanitario.Esterilizacion;
            const cumplidoReal = isEsterilizacionItem
              ? Boolean(protocolo.registro_esterilizacion)
              : req.cumplido;
            const app = aplicacionesPorProtocolo.get(req.id);

            return (
              <div
                key={req.id}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                  cumplidoReal
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-amber-200 bg-amber-50/50'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {cumplidoReal ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0D9488] mt-0.5" />
                  ) : (
                    <Clock className="h-5 w-5 shrink-0 text-[#F59E0B] mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {req.nombre_requisito}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {req.tipo_requisito} ·{' '}
                      {req.es_obligatorio_adopcion
                        ? 'Obligatorio p/ adopción'
                        : 'Opcional'}
                      {req.edad_minima_meses > 0
                        ? ` · ≥ ${req.edad_minima_meses} meses`
                        : ''}
                    </p>
                    {app && (
                      <p className="mt-1 text-[11px] text-emerald-700">
                        Aplicado el {toDateInputValue(app.fecha_aplicacion)}
                        {app.lote_producto ? ` · Lote: ${app.lote_producto}` : ''}
                      </p>
                    )}
                    {isEsterilizacionItem && protocolo.registro_esterilizacion && (
                      <p className="mt-1 text-[11px] text-emerald-700">
                        Estado: {protocolo.registro_esterilizacion.estado_procedimiento}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    cumplidoReal
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {cumplidoReal ? 'Aplicado' : 'Pendiente'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Estado actual de Esterilización */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Registro de Esterilización (RN-01)
            </h3>
            {protocolo.registro_esterilizacion ? (
              <StatusBadge
                status={protocolo.registro_esterilizacion.estado_procedimiento}
              />
            ) : (
              <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                Sin registro
              </span>
            )}
          </div>
          {protocolo.registro_esterilizacion ? (
            <div className="mt-2 grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-3">
              <div>
                <span className="text-slate-400">Procedimiento: </span>
                <strong className="text-slate-900">
                  {protocolo.registro_esterilizacion.estado_procedimiento}
                </strong>
              </div>
              {protocolo.registro_esterilizacion.fecha_cirugia && (
                <div>
                  <span className="text-slate-400">Fecha cirugía: </span>
                  <strong className="text-slate-900">
                    {toDateInputValue(
                      protocolo.registro_esterilizacion.fecha_cirugia,
                    )}
                  </strong>
                </div>
              )}
              {protocolo.registro_esterilizacion.fecha_compromiso_diferido && (
                <div>
                  <span className="text-slate-400">Compromiso diferido: </span>
                  <strong className="text-slate-900">
                    {toDateInputValue(
                      protocolo.registro_esterilizacion.fecha_compromiso_diferido,
                    )}
                  </strong>
                </div>
              )}
              {protocolo.registro_esterilizacion.motivo_exencion_temporal && (
                <div className="sm:col-span-3">
                  <span className="text-slate-400">Motivo exención: </span>
                  <span className="text-slate-800">
                    {protocolo.registro_esterilizacion.motivo_exencion_temporal}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-500">
              No se ha registrado cirugía ni exención formal. Es obligatorio para emitir el alta médica.
            </p>
          )}
        </div>

        {/* Panel Operativo Clínico (exclusivo MedicoVeterinarioAliado) */}
        {canOperateClinical && (
          <div className="space-y-6 border-t border-[#E2E8F0] pt-5">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Formulario rápido: Vacuna / Tratamiento */}
              <form
                onSubmit={handleRegistrarVacuna}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Syringe className="h-4 w-4 text-[#0D9488]" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Registrar Vacuna / Protocolo
                  </h3>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Requisito del protocolo *
                  </label>
                  <select
                    required
                    value={vacunaProtocoloId}
                    onChange={(e) => setVacunaProtocoloId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  >
                    {nonSurgicalProtocolos.map((req) => (
                      <option key={req.id} value={req.id}>
                        {req.nombre_requisito} ({req.tipo_requisito})
                        {req.cumplido ? ' ✓' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Veterinaria aliada *
                  </label>
                  <select
                    required
                    value={vacunaVetId}
                    onChange={(e) => setVacunaVetId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  >
                    {veterinarias.map((vet) => (
                      <option key={vet.id} value={vet.id}>
                        {vet.nombre_clinica}
                        {vet.convenio_activo ? '' : ' (Sin convenio)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Fecha aplicación *
                    </label>
                    <input
                      type="date"
                      required
                      value={vacunaFecha}
                      onChange={(e) => setVacunaFecha(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Próxima dosis (opcional)
                    </label>
                    <input
                      type="date"
                      value={vacunaProxima}
                      onChange={(e) => setVacunaProxima(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Lote del producto
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={vacunaLote}
                      onChange={(e) => setVacunaLote(e.target.value)}
                      placeholder="Ej: LOT-2026-A"
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Observaciones
                    </label>
                    <input
                      type="text"
                      value={vacunaObs}
                      onChange={(e) => setVacunaObs(e.target.value)}
                      placeholder="Sin reacciones adversas"
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingVacuna || !vacunaProtocoloId || !vacunaVetId}
                  className="w-full rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
                >
                  {savingVacuna ? 'Registrando...' : 'Registrar Aplicación'}
                </button>
              </form>

              {/* Formulario rápido: Esterilización / Exención */}
              <form
                onSubmit={handleRegistrarEsterilizacion}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-[#0D9488]" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Registrar Esterilización o Exención
                  </h3>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Veterinaria aliada *
                  </label>
                  <select
                    required
                    value={estVetId}
                    onChange={(e) => setEstVetId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  >
                    {veterinarias.map((vet) => (
                      <option key={vet.id} value={vet.id}>
                        {vet.nombre_clinica}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Estado del procedimiento *
                  </label>
                  <select
                    required
                    value={estEstado}
                    onChange={(e) =>
                      setEstEstado(
                        e.target.value as EstadoProcedimientoEsterilizacion,
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                  >
                    {Object.values(EstadoProcedimientoEsterilizacion).map(
                      (est) => (
                        <option key={est} value={est}>
                          {est}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                {estEstado === EstadoProcedimientoEsterilizacion.Realizada ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Fecha de cirugía *
                    </label>
                    <input
                      type="date"
                      required
                      value={estFechaCirugia}
                      onChange={(e) => setEstFechaCirugia(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                ) : (
                  <>
                    {estEstado ===
                      EstadoProcedimientoEsterilizacion.ExentoPorEdad &&
                      animal.edad_estimada_meses >= 4 && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                          ExentoPorEdad solo aplica a cachorros menores de 4 meses
                          (actual: {animal.edad_estimada_meses} meses).
                        </div>
                      )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Motivo de exención temporal *
                      </label>
                      <input
                        type="text"
                        required
                        value={estMotivoExencion}
                        onChange={(e) => setEstMotivoExencion(e.target.value)}
                        placeholder="Ej: Cachorro menor de 4 meses / Bajo peso"
                        className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Fecha compromiso diferido *
                      </label>
                      <input
                        type="date"
                        required
                        value={estFechaCompromiso}
                        onChange={(e) => setEstFechaCompromiso(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={savingEst || !estVetId}
                  className="w-full rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
                >
                  {savingEst
                    ? 'Guardando...'
                    : 'Guardar Registro de Esterilización'}
                </button>
              </form>
            </div>

            {/* Bloque Candado RN-01: Emitir / Revocar Alta Médica */}
            <div
              className={`rounded-2xl border p-5 ${
                altaVigente
                  ? 'border-emerald-300 bg-emerald-50/60'
                  : candadoRn01.bloqueado
                    ? 'border-[#EF4444]/40 bg-red-50/60'
                    : 'border-[#0D9488]/40 bg-teal-50/50'
              }`}
            >
              {altaVigente && protocolo.alta_medica ? (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-emerald-900">
                      <ShieldCheck className="h-5 w-5 text-emerald-600" />
                      <h3 className="text-sm font-bold">
                        Alta Médica Vigente —{' '}
                        {protocolo.alta_medica.codigo_certificado_sanitario}
                      </h3>
                    </div>
                    <p className="text-xs text-emerald-800">
                      Emitida el{' '}
                      {formatDateTime(protocolo.alta_medica.fecha_emision)}
                      {protocolo.alta_medica.observaciones_finales
                        ? ` · "${protocolo.alta_medica.observaciones_finales}"`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevocarModalOpen(true)}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#EF4444] hover:bg-red-50 transition-colors"
                  >
                    <ShieldAlert className="h-4 w-4" />
                    Revocar Alta Médica
                  </button>
                </div>
              ) : candadoRn01.bloqueado ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-[#EF4444]">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-red-900">
                        Candado Sanitario RN-01 Bloqueado
                      </h3>
                      <p className="mt-0.5 text-xs text-red-800">
                        No es posible emitir el Alta Médica para Adopción hasta
                        cumplir todos los requisitos obligatorios:
                      </p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-red-800">
                        {candadoRn01.motivos.map((motivo) => (
                          <li key={motivo}>{motivo}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div>
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="inline-flex w-full sm:w-auto cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-100 px-4 py-2.5 text-xs font-bold text-[#EF4444] opacity-85"
                    >
                      <Lock className="h-4 w-4" />
                      Emitir Alta Médica para Adopción
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-[#0D9488]">
                      <Unlock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-teal-900">
                        Candado Sanitario RN-01 Desbloqueado
                      </h3>
                      <p className="mt-0.5 text-xs text-teal-800">
                        Todos los requisitos obligatorios y la esterilización/exención
                        están completos. Al emitir el alta, el animal pasará
                        automáticamente a <strong>ListoParaAdopcion</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-teal-900">
                        Observaciones finales (opcional)
                      </label>
                      <input
                        type="text"
                        value={altaObs}
                        onChange={(e) => setAltaObs(e.target.value)}
                        placeholder="Apto clínicamente para adopción responsable"
                        className="mt-1 w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingAlta}
                      onClick={() => void handleEmitirAltaMedica()}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0F766E] disabled:opacity-60"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {savingAlta
                        ? 'Emitiendo...'
                        : 'Emitir Alta Médica para Adopción'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Historial Inmutable (append-only, RF-03) */}
      <section className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#0D9488]" />
            <h2 className="text-base font-semibold text-slate-900">
              Historial de Estados (Inmutable · RF-03)
            </h2>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            Registro append-only ({animal.historial_estado_animal.length})
          </span>
        </div>

        {animal.historial_estado_animal.length === 0 ? (
          <p className="text-xs text-slate-500">Sin eventos registrados.</p>
        ) : (
          <ol className="relative ml-2 space-y-4 border-l-2 border-[#E2E8F0] pl-5">
            {animal.historial_estado_animal.map((item) => (
              <li key={item.id} className="relative">
                <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#0D9488] bg-white" />
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-800">
                      <span className="text-slate-500">
                        {item.estado_anterior
                          ? resolveBadgeStyle(item.estado_anterior).label
                          : 'Ingreso'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      <StatusBadge status={item.estado_nuevo} />
                    </div>
                    <time className="text-[11px] text-slate-500">
                      {formatDateTime(item.fecha_cambio)}
                    </time>
                  </div>
                  {!isPostulante && item.motivo_cambio && (
                    <p className="mt-2 text-xs text-slate-600">
                      {item.motivo_cambio}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Modal: Cambiar estado FSM */}
      <Modal
        open={fsmModalOpen}
        title="Cambiar Estado del Animal (FSM)"
        subtitle={`Estado actual: ${resolveBadgeStyle(animal.estado_actual).label} · Bloqueo optimista v${animal.version}`}
        onClose={() => setFsmModalOpen(false)}
      >
        <form onSubmit={handleSubmitTransicion} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Estado destino *
            </label>
            <select
              required
              value={fsmEstadoNuevo}
              onChange={(e) =>
                setFsmEstadoNuevo(e.target.value as EstadoAnimal)
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              {validNextStates.map((st) => (
                <option key={st} value={st}>
                  {resolveBadgeStyle(st).label} ({st})
                </option>
              ))}
            </select>
          </div>

          {animal.estado_actual === EstadoAnimal.EnCuarentena &&
            fsmEstadoNuevo === EstadoAnimal.EnTratamiento && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                <span>
                  RF-02 exige que la <strong>Ficha Biométrica</strong> y la{' '}
                  <strong>Evaluación Conductual</strong> estén guardadas antes de
                  pasar a EnTratamiento.
                </span>
              </div>
            )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Motivo del cambio (se registrará en historial inmutable) *
            </label>
            <textarea
              required
              rows={3}
              value={fsmMotivo}
              onChange={(e) => setFsmMotivo(e.target.value)}
              placeholder="Ej: Cuarentena superada sin síntomas infecciosos; inicia protocolo sanitario."
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setFsmModalOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingFsm || !fsmEstadoNuevo}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
            >
              {savingFsm ? 'Aplicando...' : 'Confirmar Transición'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Revocar Alta Médica */}
      <Modal
        open={revocarModalOpen}
        title="Revocar Alta Médica"
        subtitle="Marca el certificado sanitario como no vigente (vigente = false)"
        onClose={() => setRevocarModalOpen(false)}
      >
        <form onSubmit={handleRevocarAltaMedica} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Observaciones de revocatoria *
            </label>
            <textarea
              required
              rows={3}
              value={revocarMotivo}
              onChange={(e) => setRevocarMotivo(e.target.value)}
              placeholder="Ej: Cuadro febril detectado antes de la entrega."
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setRevocarModalOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingRevocar}
              className="rounded-xl bg-[#EF4444] px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-60"
            >
              {savingRevocar ? 'Revocando...' : 'Confirmar Revocatoria'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
