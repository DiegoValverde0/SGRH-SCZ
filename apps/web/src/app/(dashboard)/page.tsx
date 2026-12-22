'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Home,
  PawPrint,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  EspecieAnimal,
  EstadoAnimal,
  SexoAnimal,
  TamanoAnimal,
} from '@sgrh/domain';
import {
  EmptyState,
  FeedbackBanner,
  KpiCard,
  LoadingState,
  StatusBadge,
} from '@/components/UiPrimitives';
import {
  NuevoRescateModal,
  type CrearRescateResponseDTO,
} from '@/components/NuevoRescateModal';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { resolveBadgeStyle } from '@/lib/strategies/badge.strategies';
import { roleNavigationContext } from '@/lib/strategies/nav.strategies';

interface DashboardKpisDTO {
  readonly total_animales: number;
  readonly animales_por_estado: Record<EstadoAnimal, number>;
  readonly cupos_hogares_ocupados: number;
  readonly capacidad_hogares_total: number;
  readonly cumplimiento_seguimiento_pct: number;
  readonly alertas_abiertas_alta_critica: number;
}

interface AnimalResumenDTO {
  readonly id: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly especie: EspecieAnimal;
  readonly raza_mestizaje: string;
  readonly sexo: SexoAnimal;
  readonly edad_estimada_meses: number;
  readonly tamano: TamanoAnimal;
  readonly estado_actual: EstadoAnimal;
  readonly fecha_ingreso: string;
}

const ESTADO_BAR_COLORS: Record<EstadoAnimal, string> = {
  [EstadoAnimal.Reportado]: 'bg-slate-400',
  [EstadoAnimal.EnCuarentena]: 'bg-[#F59E0B]',
  [EstadoAnimal.EnTratamiento]: 'bg-sky-500',
  [EstadoAnimal.ListoParaAdopcion]: 'bg-[#0D9488]',
  [EstadoAnimal.EnProcesoAdopcion]: 'bg-indigo-500',
  [EstadoAnimal.Adoptado]: 'bg-emerald-500',
  [EstadoAnimal.CerradoExitoso]: 'bg-emerald-700',
};

const ESTADO_ORDER: readonly EstadoAnimal[] = [
  EstadoAnimal.EnCuarentena,
  EstadoAnimal.EnTratamiento,
  EstadoAnimal.ListoParaAdopcion,
  EstadoAnimal.EnProcesoAdopcion,
  EstadoAnimal.Adoptado,
  EstadoAnimal.CerradoExitoso,
  EstadoAnimal.Reportado,
];

function formatSla(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.round((minutos / 60) * 10) / 10;
  return `${horas} h (${minutos} min)`;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();

  const strategy = user ? roleNavigationContext.forRole(user.rol) : null;
  const canViewKpis = Boolean(strategy?.visibleNavIds.includes('panel'));

  const [kpis, setKpis] = useState<DashboardKpisDTO | null>(null);
  const [animales, setAnimales] = useState<AnimalResumenDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [rescateModalOpen, setRescateModalOpen] = useState(false);
  const [rescateSuccess, setRescateSuccess] =
    useState<CrearRescateResponseDTO | null>(null);

  const cargarPanel = useCallback(async () => {
    if (!canViewKpis) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [kpisData, animalesData] = await Promise.all([
        apiFetch<DashboardKpisDTO>('/dashboard/kpis'),
        apiFetch<AnimalResumenDTO[]>('/animales'),
      ]);
      setKpis(kpisData);
      setAnimales(animalesData);
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo cargar el panel operativo.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  }, [canViewKpis]);

  useEffect(() => {
    if (strategy && !canViewKpis) {
      router.replace(strategy.defaultRoute);
      return;
    }
    void cargarPanel();
  }, [strategy, canViewKpis, router, cargarPanel]);

  if (!user || !strategy) {
    return <LoadingState label="Cargando perfil..." />;
  }

  if (!canViewKpis) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <div className="card-surface p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
            <PawPrint className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Redirigiendo a tu espacio de trabajo
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Tu rol <strong>{strategy.displayLabel}</strong> opera directamente
              desde su módulo asignado.
            </p>
          </div>
          <Link
            href={strategy.defaultRoute}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0F766E] transition-colors"
          >
            Ir a mi módulo principal
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  const handleOpenRescateModal = () => {
    setRescateModalOpen(true);
  };

  const handleRescateSuccess = async (created: CrearRescateResponseDTO) => {
    setRescateSuccess(created);
    await cargarPanel();
  };

  const ocupacionPct =
    kpis && kpis.capacidad_hogares_total > 0
      ? Math.round(
          (kpis.cupos_hogares_ocupados / kpis.capacidad_hogares_total) * 100,
        )
      : 0;

  const animalesRecientes = animales.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Panel General Operativo
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Monitoreo en vivo de rescates, hogares temporales y seguimiento post-adopción.
          </p>
        </div>
        {strategy.canCreateRescate && (
          <button
            type="button"
            onClick={handleOpenRescateModal}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0F766E] transition-colors"
          >
            <Plus className="h-4 w-4" />
            + Nuevo Rescate
          </button>
        )}
      </div>

      {errorMsg && (
        <FeedbackBanner
          kind="error"
          title={errorMsg}
          onClose={() => setErrorMsg(null)}
        />
      )}

      {rescateSuccess && (
        <FeedbackBanner
          kind="success"
          title={`Rescate registrado: ${rescateSuccess.animal.nombre_temporal} (${rescateSuccess.animal.codigo_unico_animal}) — Reporte ${rescateSuccess.reporte.codigo_reporte}`}
          details={[
            `Prioridad (PrioridadRescateContext): Nivel ${rescateSuccess.prioridad.nivel_prioridad} · Urgencia ${rescateSuccess.prioridad.urgencia} · SLA ${formatSla(rescateSuccess.prioridad.sla_minutos)}`,
            `Cuarentena inmediata: ${rescateSuccess.prioridad.requiere_cuarentena_inmediata ? 'Sí' : 'Estándar'} · Notificar coordinador: ${rescateSuccess.prioridad.notificar_coordinador ? 'Sí' : 'No'}`,
            rescateSuccess.prioridad.recomendacion_operativa,
          ]}
          onClose={() => setRescateSuccess(null)}
        />
      )}

      {loading ? (
        <LoadingState label="Cargando indicadores del refugio..." />
      ) : (
        <>
          {/* 4 Tarjetas KPI */}
          <section
            aria-label="Indicadores clave"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <KpiCard
              label="Total Animales"
              value={kpis?.total_animales ?? 0}
              hint="Registros activos en flujo"
              icon={<PawPrint className="h-5 w-5" />}
              tone="brand"
            />
            <KpiCard
              label="Cupos Hogares"
              value={`${kpis?.cupos_hogares_ocupados ?? 0} / ${kpis?.capacidad_hogares_total ?? 0}`}
              hint={`${ocupacionPct}% de capacidad ocupada`}
              icon={<Home className="h-5 w-5" />}
              tone={ocupacionPct >= 85 ? 'warn' : 'default'}
            />
            <KpiCard
              label="Cumplimiento Seguimiento"
              value={`${kpis?.cumplimiento_seguimiento_pct ?? 0} %`}
              hint="Hitos 30 / 90 / 180 días"
              icon={<Activity className="h-5 w-5" />}
              tone="brand"
            />
            <KpiCard
              label="Alertas Alta / Crítica"
              value={kpis?.alertas_abiertas_alta_critica ?? 0}
              hint="Alertas abiertas de bienestar"
              icon={<ShieldAlert className="h-5 w-5" />}
              tone={
                (kpis?.alertas_abiertas_alta_critica ?? 0) > 0
                  ? 'danger'
                  : 'default'
              }
            />
          </section>

          {/* Distribución por estado + Rescates recientes */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="card-surface p-5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Distribución por Estado
                </h2>
                <span className="text-xs font-medium text-slate-500">
                  Total: {kpis?.total_animales ?? 0}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {ESTADO_ORDER.map((estado) => {
                  const count = kpis?.animales_por_estado[estado] ?? 0;
                  const total = kpis?.total_animales ?? 0;
                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                  const style = resolveBadgeStyle(estado);
                  return (
                    <div key={estado} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          {style.label}
                        </span>
                        <span className="tabular-nums text-slate-500">
                          <strong className="text-slate-900">{count}</strong> (
                          {pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${ESTADO_BAR_COLORS[estado]}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card-surface p-5 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Animales Recientes
                </h2>
                <Link
                  href="/animales"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
                >
                  Ver catálogo completo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {animalesRecientes.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="Aún no hay animales registrados"
                    description="Registra el primer rescate para iniciar el expediente y el flujo sanitario."
                  />
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {animalesRecientes.map((animal) => (
                    <Link
                      key={animal.id}
                      href={`/animales/${animal.id}`}
                      className="group flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 transition-colors hover:border-[#0D9488] hover:bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono font-medium text-slate-500">
                            {animal.codigo_unico_animal}
                          </p>
                          <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-[#0D9488]">
                            {animal.nombre_temporal}
                          </p>
                        </div>
                        <StatusBadge status={animal.estado_actual} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{animal.especie}</span>
                        <span>·</span>
                        <span>{animal.edad_estimada_meses} meses</span>
                        <span>·</span>
                        <span>{animal.tamano}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* Modal + Nuevo Rescate */}
      <NuevoRescateModal
        open={rescateModalOpen}
        onClose={() => setRescateModalOpen(false)}
        onSuccess={handleRescateSuccess}
      />
    </div>
  );
}
