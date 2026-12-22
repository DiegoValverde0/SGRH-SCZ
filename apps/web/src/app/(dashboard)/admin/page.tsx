'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  FilePlus2,
  Phone,
  Plus,
  ShieldCheck,
  Syringe,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  EspecieAnimal,
  RolUsuario,
  TipoRequisitoSanitario,
} from '@sgrh/domain';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleNavigationContext } from '@/lib/strategies/nav.strategies';
import {
  EmptyState,
  FeedbackBanner,
  LoadingState,
  Modal,
  StatusBadge,
} from '@/components/UiPrimitives';

interface VeterinariaDTO {
  readonly id: string;
  readonly nombre_clinica: string;
  readonly nit_registro: string;
  readonly direccion: string;
  readonly telefono_emergencia: string;
  readonly convenio_activo: boolean;
}

interface ProtocoloSanitarioDTO {
  readonly id: string;
  readonly especie: EspecieAnimal;
  readonly nombre_requisito: string;
  readonly tipo_requisito: TipoRequisitoSanitario;
  readonly edad_minima_meses: number;
  readonly es_obligatorio_adopcion: boolean;
  readonly orden_secuencia: number;
}

interface UsuarioDTO {
  readonly id: string;
  readonly nombre_completo: string;
  readonly email: string;
  readonly rol: RolUsuario;
  readonly activo: boolean;
  readonly creado_en: string;
}

type TabAdmin = 'veterinarias' | 'protocolos' | 'usuarios';

interface FeedbackState {
  readonly kind: 'error' | 'success' | 'info';
  readonly title: string;
  readonly details?: readonly string[];
}

export default function AdminPage() {
  const { user } = useAuth();
  const strategy = useMemo(
    () => (user ? roleNavigationContext.forRole(user.rol) : null),
    [user],
  );
  const canManageAdmin = strategy?.canManageAdmin ?? false;
  const canManageUsers = strategy?.canManageUsers ?? false;

  const [tab, setTab] = useState<TabAdmin>('veterinarias');
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    if (!canManageUsers && tab === 'usuarios') {
      setTab('veterinarias');
    }
  }, [canManageUsers, tab]);

  // Datos
  const [veterinarias, setVeterinarias] = useState<VeterinariaDTO[]>([]);
  const [loadingVets, setLoadingVets] = useState(false);

  const [protocolos, setProtocolos] = useState<ProtocoloSanitarioDTO[]>([]);
  const [loadingProtocolos, setLoadingProtocolos] = useState(false);
  const [especieFiltro, setEspecieFiltro] = useState<EspecieAnimal | ''>('');

  const [usuarios, setUsuarios] = useState<UsuarioDTO[]>([]);
  const [loadingUsuarios, setLoadingUsuarios] = useState(false);

  // Modal Veterinaria (create/edit)
  const [vetModalOpen, setVetModalOpen] = useState(false);
  const [editingVet, setEditingVet] = useState<VeterinariaDTO | null>(null);
  const [vetForm, setVetForm] = useState({
    nombre_clinica: '',
    nit_registro: '',
    direccion: '',
    telefono_emergencia: '',
    convenio_activo: true,
  });

  // Modal Protocolo (create/edit)
  const [protoModalOpen, setProtoModalOpen] = useState(false);
  const [editingProto, setEditingProto] =
    useState<ProtocoloSanitarioDTO | null>(null);
  const [protoForm, setProtoForm] = useState({
    especie: EspecieAnimal.Perro as EspecieAnimal,
    nombre_requisito: '',
    tipo_requisito: TipoRequisitoSanitario.Vacuna as TipoRequisitoSanitario,
    edad_minima_meses: 2,
    es_obligatorio_adopcion: true,
    orden_secuencia: 1,
  });

  // Modal Usuario (create)
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    nombre_completo: '',
    email: '',
    password: '',
    rol: RolUsuario.VoluntarioHogarTemporal as RolUsuario,
    activo: true,
  });

  const [submitting, setSubmitting] = useState(false);

  const showError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiClientError) {
      setFeedback({ kind: 'error', title: err.message, details: err.details });
    } else {
      setFeedback({ kind: 'error', title: fallback });
    }
  }, []);

  const cargarVeterinarias = useCallback(async () => {
    setLoadingVets(true);
    try {
      const data = await apiFetch<VeterinariaDTO[]>('/veterinarias');
      setVeterinarias(data);
    } catch (err) {
      showError(err, 'No se pudieron cargar las veterinarias aliadas.');
    } finally {
      setLoadingVets(false);
    }
  }, [showError]);

  const cargarProtocolos = useCallback(async () => {
    setLoadingProtocolos(true);
    try {
      const query = especieFiltro ? `?especie=${especieFiltro}` : '';
      const data = await apiFetch<ProtocoloSanitarioDTO[]>(
        `/protocolos-sanitarios${query}`,
      );
      setProtocolos(data);
    } catch (err) {
      showError(err, 'No se pudieron cargar los protocolos sanitarios.');
    } finally {
      setLoadingProtocolos(false);
    }
  }, [especieFiltro, showError]);

  const cargarUsuarios = useCallback(async () => {
    if (!canManageUsers) return;
    setLoadingUsuarios(true);
    try {
      const data = await apiFetch<UsuarioDTO[]>('/usuarios');
      setUsuarios(data);
    } catch (err) {
      showError(err, 'No se pudo cargar la lista de usuarios.');
    } finally {
      setLoadingUsuarios(false);
    }
  }, [canManageUsers, showError]);

  useEffect(() => {
    if (tab === 'veterinarias') {
      void cargarVeterinarias();
    } else if (tab === 'protocolos') {
      void cargarProtocolos();
    } else if (tab === 'usuarios' && canManageUsers) {
      void cargarUsuarios();
    }
  }, [tab, canManageUsers, cargarVeterinarias, cargarProtocolos, cargarUsuarios]);

  // Handlers Veterinaria
  const abrirCrearVet = () => {
    setEditingVet(null);
    setVetForm({
      nombre_clinica: '',
      nit_registro: '',
      direccion: '',
      telefono_emergencia: '',
      convenio_activo: true,
    });
    setVetModalOpen(true);
  };

  const abrirEditarVet = (v: VeterinariaDTO) => {
    setEditingVet(v);
    setVetForm({
      nombre_clinica: v.nombre_clinica,
      nit_registro: v.nit_registro,
      direccion: v.direccion,
      telefono_emergencia: v.telefono_emergencia,
      convenio_activo: v.convenio_activo,
    });
    setVetModalOpen(true);
  };

  const handleGuardarVet = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingVet) {
        await apiFetch(`/veterinarias/${editingVet.id}`, {
          method: 'PATCH',
          body: vetForm,
        });
        setFeedback({ kind: 'success', title: 'Veterinaria aliada actualizada.' });
      } else {
        await apiFetch('/veterinarias', {
          method: 'POST',
          body: vetForm,
        });
        setFeedback({ kind: 'success', title: 'Veterinaria aliada registrada.' });
      }
      setVetModalOpen(false);
      await cargarVeterinarias();
    } catch (err) {
      showError(err, 'No se pudo guardar la veterinaria aliada.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handlers Protocolo
  const abrirCrearProto = () => {
    setEditingProto(null);
    setProtoForm({
      especie: EspecieAnimal.Perro,
      nombre_requisito: '',
      tipo_requisito: TipoRequisitoSanitario.Vacuna,
      edad_minima_meses: 2,
      es_obligatorio_adopcion: true,
      orden_secuencia: protocolos.length + 1,
    });
    setProtoModalOpen(true);
  };

  const abrirEditarProto = (p: ProtocoloSanitarioDTO) => {
    setEditingProto(p);
    setProtoForm({
      especie: p.especie,
      nombre_requisito: p.nombre_requisito,
      tipo_requisito: p.tipo_requisito,
      edad_minima_meses: p.edad_minima_meses,
      es_obligatorio_adopcion: p.es_obligatorio_adopcion,
      orden_secuencia: p.orden_secuencia,
    });
    setProtoModalOpen(true);
  };

  const handleGuardarProto = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...protoForm,
        edad_minima_meses: Number(protoForm.edad_minima_meses),
        orden_secuencia: Number(protoForm.orden_secuencia),
      };
      if (editingProto) {
        await apiFetch(`/protocolos-sanitarios/${editingProto.id}`, {
          method: 'PATCH',
          body: payload,
        });
        setFeedback({ kind: 'success', title: 'Protocolo sanitario actualizado.' });
      } else {
        await apiFetch('/protocolos-sanitarios', {
          method: 'POST',
          body: payload,
        });
        setFeedback({ kind: 'success', title: 'Protocolo sanitario registrado.' });
      }
      setProtoModalOpen(false);
      await cargarProtocolos();
    } catch (err) {
      showError(err, 'No se pudo guardar el protocolo sanitario.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handlers Usuario
  const handleCrearUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/usuarios', {
        method: 'POST',
        body: userForm,
      });
      setUserModalOpen(false);
      setUserForm({
        nombre_completo: '',
        email: '',
        password: '',
        rol: RolUsuario.VoluntarioHogarTemporal,
        activo: true,
      });
      setFeedback({ kind: 'success', title: 'Usuario creado correctamente.' });
      await cargarUsuarios();
    } catch (err) {
      showError(err, 'No se pudo crear el usuario.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEstadoUsuario = async (u: UsuarioDTO) => {
    setSubmitting(true);
    try {
      await apiFetch(`/usuarios/${u.id}/estado`, {
        method: 'PATCH',
        body: { activo: !u.activo },
      });
      setFeedback({
        kind: 'success',
        title: `Usuario ${u.nombre_completo} ${!u.activo ? 'activado' : 'desactivado'}.`,
      });
      await cargarUsuarios();
    } catch (err) {
      showError(err, 'No se pudo actualizar el estado del usuario.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Catálogos Operativos y Usuarios
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Administración de clínicas veterinarias aliadas, protocolos por especie y cuentas RBAC.
          </p>
        </div>

        {canManageAdmin && tab === 'veterinarias' && (
          <button
            type="button"
            onClick={abrirCrearVet}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E]"
          >
            <Plus className="h-4 w-4" />
            Nueva Veterinaria
          </button>
        )}
        {canManageAdmin && tab === 'protocolos' && (
          <button
            type="button"
            onClick={abrirCrearProto}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E]"
          >
            <FilePlus2 className="h-4 w-4" />
            Nuevo Requisito
          </button>
        )}
        {canManageUsers && tab === 'usuarios' && (
          <button
            type="button"
            onClick={() => setUserModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E]"
          >
            <Plus className="h-4 w-4" />
            Nuevo Usuario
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
          onClick={() => setTab('veterinarias')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'veterinarias'
              ? 'bg-[#0D9488] text-white'
              : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Veterinarias aliadas
        </button>
        <button
          type="button"
          onClick={() => setTab('protocolos')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'protocolos'
              ? 'bg-[#0D9488] text-white'
              : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
          }`}
        >
          <Syringe className="h-4 w-4" />
          Protocolos sanitarios
        </button>
        {canManageUsers && (
          <button
            type="button"
            onClick={() => setTab('usuarios')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === 'usuarios'
                ? 'bg-[#0D9488] text-white'
                : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
            }`}
          >
            <Users className="h-4 w-4" />
            Usuarios
          </button>
        )}
      </div>

      {/* TAB 1: VETERINARIAS ALIADAS */}
      {tab === 'veterinarias' && (
        <>
          {loadingVets ? (
            <LoadingState label="Cargando veterinarias aliadas..." />
          ) : veterinarias.length === 0 ? (
            <EmptyState
              title="Sin veterinarias registradas"
              description="Registra las clínicas veterinarias aliadas que emitirán vacunas, esterilizaciones y altas médicas."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {veterinarias.map((vet) => (
                <div
                  key={vet.id}
                  className="card-surface p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-bold text-slate-900">
                          {vet.nombre_clinica}
                        </h2>
                        <p className="font-mono text-xs text-slate-500">
                          NIT: {vet.nit_registro}
                        </p>
                      </div>
                      <StatusBadge
                        status={vet.convenio_activo ? 'Activo' : 'Suspendido'}
                      />
                    </div>
                    <p className="text-xs text-slate-600">{vet.direccion}</p>
                    <p className="flex items-center gap-1.5 text-xs text-slate-600">
                      <Phone className="h-3.5 w-3.5 text-[#0D9488]" />
                      {vet.telefono_emergencia}
                    </p>
                  </div>

                  {canManageAdmin && (
                    <button
                      type="button"
                      onClick={() => abrirEditarVet(vet)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar clínica
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 2: PROTOCOLOS SANITARIOS */}
      {tab === 'protocolos' && (
        <div className="space-y-4">
          <div className="card-surface p-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600">Especie:</span>
            {[
              { value: '', label: 'Todas' },
              { value: EspecieAnimal.Perro, label: 'Perros' },
              { value: EspecieAnimal.Gato, label: 'Gatos' },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() =>
                  setEspecieFiltro(opt.value as EspecieAnimal | '')
                }
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  especieFiltro === opt.value
                    ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                    : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {loadingProtocolos ? (
            <LoadingState label="Cargando protocolos sanitarios..." />
          ) : protocolos.length === 0 ? (
            <EmptyState
              title="Sin requisitos configurados"
              description="Agrega vacunas, desparasitaciones o exámenes clínicos obligatorios por especie."
            />
          ) : (
            <div className="space-y-2.5">
              {protocolos.map((p) => (
                <div
                  key={p.id}
                  className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-xs font-bold text-[#0D9488]">
                        #{p.orden_secuencia} · {p.especie}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {p.nombre_requisito}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {p.tipo_requisito}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Edad mínima: {p.edad_minima_meses} meses ·{' '}
                      {p.es_obligatorio_adopcion
                        ? 'Obligatorio para alta médica (RN-01)'
                        : 'Opcional / complementario'}
                    </p>
                  </div>
                  {canManageAdmin && (
                    <button
                      type="button"
                      onClick={() => abrirEditarProto(p)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: USUARIOS (solo AdministradorRefugio) */}
      {tab === 'usuarios' && canManageUsers && (
        <>
          {loadingUsuarios ? (
            <LoadingState label="Cargando cuentas de usuario..." />
          ) : usuarios.length === 0 ? (
            <EmptyState
              title="Sin usuarios registrados"
              description="Crea cuentas operativas para coordinadores, veterinarios, evaluadores y voluntarios."
            />
          ) : (
            <div className="space-y-2.5">
              {usuarios.map((u) => {
                const isSelf = u.id === user?.id;
                return (
                  <div
                    key={u.id}
                    className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {u.nombre_completo}
                        </span>
                        <StatusBadge
                          status={u.activo ? 'Activo' : 'Suspendido'}
                        />
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                          <ShieldCheck className="h-3 w-3 text-[#0D9488]" />
                          {u.rol}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500">{u.email}</p>
                      <p className="font-mono text-[10px] text-slate-400 break-all">
                        ID: {u.id}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={submitting || (isSelf && u.activo)}
                      onClick={() => void handleToggleEstadoUsuario(u)}
                      title={
                        isSelf && u.activo
                          ? 'No puedes desactivar tu propia cuenta'
                          : undefined
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold shrink-0 disabled:cursor-not-allowed disabled:opacity-45 ${
                        u.activo
                          ? 'border border-red-200 bg-red-50 text-[#EF4444] hover:bg-red-100'
                          : 'bg-[#0D9488] text-white hover:bg-[#0F766E]'
                      }`}
                    >
                      {u.activo ? (
                        <>
                          <UserMinus className="h-3.5 w-3.5" />
                          Desactivar
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          Activar
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* MODAL: VETERINARIA */}
      <Modal
        open={vetModalOpen}
        onClose={() => setVetModalOpen(false)}
        title={
          editingVet ? 'Editar Veterinaria Aliada' : 'Nueva Veterinaria Aliada'
        }
      >
        <form onSubmit={handleGuardarVet} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nombre de la clínica
            </label>
            <input
              type="text"
              required
              value={vetForm.nombre_clinica}
              onChange={(e) =>
                setVetForm((p) => ({ ...p, nombre_clinica: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NIT / Registro
              </label>
              <input
                type="text"
                required
                value={vetForm.nit_registro}
                onChange={(e) =>
                  setVetForm((p) => ({ ...p, nit_registro: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Teléfono de emergencia
              </label>
              <input
                type="text"
                required
                value={vetForm.telefono_emergencia}
                onChange={(e) =>
                  setVetForm((p) => ({
                    ...p,
                    telefono_emergencia: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Dirección
            </label>
            <input
              type="text"
              required
              value={vetForm.direccion}
              onChange={(e) =>
                setVetForm((p) => ({ ...p, direccion: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={vetForm.convenio_activo}
              onChange={(e) =>
                setVetForm((p) => ({ ...p, convenio_activo: e.target.checked }))
              }
              className="accent-[#0D9488]"
            />
            <span>Convenio activo</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setVetModalOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: PROTOCOLO SANITARIO */}
      <Modal
        open={protoModalOpen}
        onClose={() => setProtoModalOpen(false)}
        title={
          editingProto
            ? 'Editar Requisito Sanitario'
            : 'Nuevo Requisito Sanitario'
        }
      >
        <form onSubmit={handleGuardarProto} className="space-y-3.5 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Especie
              </label>
              <select
                value={protoForm.especie}
                onChange={(e) =>
                  setProtoForm((p) => ({
                    ...p,
                    especie: e.target.value as EspecieAnimal,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                {Object.values(EspecieAnimal).map((es) => (
                  <option key={es} value={es}>
                    {es}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de requisito
              </label>
              <select
                value={protoForm.tipo_requisito}
                onChange={(e) =>
                  setProtoForm((p) => ({
                    ...p,
                    tipo_requisito: e.target.value as TipoRequisitoSanitario,
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              >
                {Object.values(TipoRequisitoSanitario).map((tr) => (
                  <option key={tr} value={tr}>
                    {tr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nombre del requisito
            </label>
            <input
              type="text"
              required
              value={protoForm.nombre_requisito}
              onChange={(e) =>
                setProtoForm((p) => ({
                  ...p,
                  nombre_requisito: e.target.value,
                }))
              }
              placeholder="Ej. Vacuna Antirrábica"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Edad mínima (meses)
              </label>
              <input
                type="number"
                min={0}
                max={360}
                required
                value={protoForm.edad_minima_meses}
                onChange={(e) =>
                  setProtoForm((p) => ({
                    ...p,
                    edad_minima_meses: Number(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Orden de secuencia
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                required
                value={protoForm.orden_secuencia}
                onChange={(e) =>
                  setProtoForm((p) => ({
                    ...p,
                    orden_secuencia: Number(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={protoForm.es_obligatorio_adopcion}
              onChange={(e) =>
                setProtoForm((p) => ({
                  ...p,
                  es_obligatorio_adopcion: e.target.checked,
                }))
              }
              className="accent-[#0D9488]"
            />
            <span>Obligatorio para emitir alta médica de adopción (RN-01)</span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setProtoModalOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: NUEVO USUARIO */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title="Crear Cuenta de Usuario"
        subtitle="Las contraseñas se almacenan con hash bcrypt y nunca se exponen."
      >
        <form onSubmit={handleCrearUsuario} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nombre completo
            </label>
            <input
              type="text"
              required
              value={userForm.nombre_completo}
              onChange={(e) =>
                setUserForm((p) => ({ ...p, nombre_completo: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={userForm.email}
              onChange={(e) =>
                setUserForm((p) => ({ ...p, email: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Contraseña (mínimo 8 caracteres)
            </label>
            <input
              type="password"
              minLength={8}
              maxLength={256}
              required
              value={userForm.password}
              onChange={(e) =>
                setUserForm((p) => ({ ...p, password: e.target.value }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rol RBAC
            </label>
            <select
              value={userForm.rol}
              onChange={(e) =>
                setUserForm((p) => ({
                  ...p,
                  rol: e.target.value as RolUsuario,
                }))
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm"
            >
              {Object.values(RolUsuario).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={userForm.activo}
              onChange={(e) =>
                setUserForm((p) => ({ ...p, activo: e.target.checked }))
              }
              className="accent-[#0D9488]"
            />
            <span>Cuenta activa inmediatamente</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
            >
              Crear Usuario
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
