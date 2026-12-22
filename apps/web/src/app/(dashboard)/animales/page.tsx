'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Filter,
  PawPrint,
  Plus,
  Search,
  X,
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

interface AnimalCatalogoDTO {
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

type EspecieFilter = 'Todos' | EspecieAnimal;

function AnimalesCatalogoContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const qParam = searchParams.get('q') ?? '';

  const strategy = user ? roleNavigationContext.forRole(user.rol) : null;

  const [especieFilter, setEspecieFilter] = useState<EspecieFilter>('Todos');
  const [estadoFilter, setEstadoFilter] = useState<string>('');
  const [searchText, setSearchText] = useState(qParam);

  const [animales, setAnimales] = useState<AnimalCatalogoDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [rescateModalOpen, setRescateModalOpen] = useState(false);
  const [rescateSuccess, setRescateSuccess] =
    useState<CrearRescateResponseDTO | null>(null);

  useEffect(() => {
    setSearchText(qParam);
  }, [qParam]);

  const cargarAnimales = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (especieFilter !== 'Todos') {
        params.set('especie', especieFilter);
      }
      if (estadoFilter) {
        params.set('estado_actual', estadoFilter);
      }
      const query = params.toString();
      const path = query ? `/animales?${query}` : '/animales';
      const data = await apiFetch<AnimalCatalogoDTO[]>(path);
      setAnimales(data);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo cargar el catálogo de animales.',
      );
    } finally {
      setLoading(false);
    }
  }, [especieFilter, estadoFilter]);

  useEffect(() => {
    void cargarAnimales();
  }, [cargarAnimales]);

  const filteredAnimales = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return animales;
    return animales.filter(
      (a) =>
        a.codigo_unico_animal.toLowerCase().includes(q) ||
        a.nombre_temporal.toLowerCase().includes(q) ||
        a.raza_mestizaje.toLowerCase().includes(q),
    );
  }, [animales, searchText]);

  const handleSearchChange = (value: string) => {
    setSearchText(value);
    const trimmed = value.trim();
    const nextUrl = trimmed
      ? `/animales?q=${encodeURIComponent(trimmed)}`
      : '/animales';
    router.replace(nextUrl, { scroll: false });
  };

  const handleOpenRescate = () => {
    setRescateModalOpen(true);
  };

  const handleRescateSuccess = async (created: CrearRescateResponseDTO) => {
    setRescateSuccess(created);
    await cargarAnimales();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Catálogo de Rescates y Animales
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Consulta expedientes, estados sanitarios y disponibilidad para adopción.
          </p>
        </div>
        {strategy?.canCreateRescate && (
          <button
            type="button"
            onClick={handleOpenRescate}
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
          title={`Rescate creado: ${rescateSuccess.animal.nombre_temporal} (${rescateSuccess.animal.codigo_unico_animal})`}
          details={[
            `Reporte ${rescateSuccess.reporte.codigo_reporte} · Prioridad Nivel ${rescateSuccess.prioridad.nivel_prioridad} · SLA ${rescateSuccess.prioridad.sla_minutos} min`,
            rescateSuccess.prioridad.recomendacion_operativa,
          ]}
          onClose={() => setRescateSuccess(null)}
        />
      )}

      {/* Barra de filtros */}
      <div className="card-surface p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* 1-click especie pills */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filtrar por especie"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-1">
              <Filter className="h-3.5 w-3.5" />
              Especie:
            </span>
            {(['Todos', EspecieAnimal.Perro, EspecieAnimal.Gato] as const).map(
              (esp) => {
                const active = especieFilter === esp;
                return (
                  <button
                    key={esp}
                    type="button"
                    onClick={() => setEspecieFilter(esp)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#0D9488] bg-[#0D9488] text-white'
                        : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {esp}
                  </button>
                );
              },
            )}
          </div>

          {/* Estado + búsqueda */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <select
              aria-label="Filtrar por estado"
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value)}
              className="w-full sm:w-52 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              <option value="">Todos los estados</option>
              {Object.values(EstadoAnimal).map((est) => (
                <option key={est} value={est}>
                  {resolveBadgeStyle(est).label}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Buscar SCZ-* o nombre..."
                aria-label="Buscar por código SCZ o nombre temporal"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs text-slate-500">
          <span>
            Mostrando <strong className="text-slate-900">{filteredAnimales.length}</strong>{' '}
            {filteredAnimales.length === 1 ? 'animal' : 'animales'}
            {searchText.trim() ? ` para "${searchText.trim()}"` : ''}
          </span>
          {(especieFilter !== 'Todos' || estadoFilter || searchText) && (
            <button
              type="button"
              onClick={() => {
                setEspecieFilter('Todos');
                setEstadoFilter('');
                handleSearchChange('');
              }}
              className="font-medium text-[#0D9488] hover:underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Grid de resultados */}
      {loading ? (
        <LoadingState label="Cargando animales..." />
      ) : filteredAnimales.length === 0 ? (
        <EmptyState
          title="No se encontraron animales"
          description="Prueba ajustando los filtros de especie, estado o el término de búsqueda."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredAnimales.map((animal) => (
            <article
              key={animal.id}
              className="card-surface flex flex-col justify-between p-5 transition-shadow hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                      {animal.codigo_unico_animal}
                    </span>
                    <h2 className="mt-1.5 truncate text-base font-bold text-slate-900">
                      {animal.nombre_temporal}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {animal.raza_mestizaje}
                    </p>
                  </div>
                  <StatusBadge status={animal.estado_actual} />
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAFC] p-3 text-xs">
                  <div>
                    <dt className="text-slate-400">Especie</dt>
                    <dd className="font-semibold text-slate-800">
                      {animal.especie}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Edad</dt>
                    <dd className="font-semibold text-slate-800">
                      {animal.edad_estimada_meses} meses
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Tamaño</dt>
                    <dd className="font-semibold text-slate-800">
                      {animal.tamano}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Sexo</dt>
                    <dd className="font-semibold text-slate-800">
                      {animal.sexo}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <PawPrint className="h-3.5 w-3.5 text-[#0D9488]" />
                  Ingreso:{' '}
                  {new Date(animal.fecha_ingreso).toLocaleDateString('es-BO')}
                </span>
                <Link
                  href={`/animales/${animal.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 px-3 py-1.5 text-xs font-semibold text-[#0D9488] hover:bg-[#0D9488] hover:text-white transition-colors"
                >
                  Ver expediente
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal + Nuevo Rescate */}
      <NuevoRescateModal
        open={rescateModalOpen}
        onClose={() => setRescateModalOpen(false)}
        onSuccess={handleRescateSuccess}
        subtitle="Ingresa los datos del reporte y del animal rescatado"
      />
    </div>
  );
}

export default function AnimalesPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando catálogo..." />}>
      <AnimalesCatalogoContent />
    </Suspense>
  );
}
