'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Sparkles } from 'lucide-react';
import {
  EspecieAnimal,
  EstadoAnimal,
  SexoAnimal,
  TamanoAnimal,
  UrgenciaRescate,
  ZONAS_SANTA_CRUZ,
  type PrioridadRescateResultado,
} from '@sgrh/domain';
import { FeedbackBanner, Modal } from '@/components/UiPrimitives';
import { ApiClientError, apiFetch } from '@/lib/api';

export interface AnimalRescateResumenDTO {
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

export interface CrearRescateResponseDTO {
  readonly reporte: {
    readonly id: string;
    readonly codigo_reporte: string;
    readonly zona_ubicacion: string;
    readonly urgencia: UrgenciaRescate;
  };
  readonly animal: AnimalRescateResumenDTO;
  readonly prioridad: PrioridadRescateResultado;
}

interface RescateFormState {
  zona_ubicacion: string;
  urgencia: UrgenciaRescate;
  descripcion_situacion: string;
  nombre_temporal: string;
  especie: EspecieAnimal;
  raza_mestizaje: string;
  sexo: SexoAnimal;
  edad_estimada_meses: string;
  tamano: TamanoAnimal;
  foto_inicial_url: string;
}

const INITIAL_RESCATE_FORM: RescateFormState = {
  zona_ubicacion: ZONAS_SANTA_CRUZ[0],
  urgencia: UrgenciaRescate.Media,
  descripcion_situacion: '',
  nombre_temporal: '',
  especie: EspecieAnimal.Perro,
  raza_mestizaje: 'Mestizo',
  sexo: SexoAnimal.Macho,
  edad_estimada_meses: '6',
  tamano: TamanoAnimal.Mediano,
  foto_inicial_url: '',
};

export function NuevoRescateModal({
  open,
  onClose,
  onSuccess,
  subtitle = 'Genera reporte REP, expediente SCZ e ingreso inmediato a cuarentena',
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: (created: CrearRescateResponseDTO) => Promise<void> | void;
  subtitle?: string;
}) {
  const [form, setForm] = useState<RescateFormState>(INITIAL_RESCATE_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<{
    title: string;
    details?: readonly string[];
  } | null>(null);

  useEffect(() => {
    if (open) {
      setForm(INITIAL_RESCATE_FORM);
      setModalError(null);
    }
  }, [open]);

  const handleSubmitRescate = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const edad = Number(form.edad_estimada_meses);
    if (!Number.isInteger(edad) || edad < 0 || edad > 360) {
      setModalError({
        title: 'La edad estimada debe ser un entero entre 0 y 360 meses.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        zona_ubicacion: form.zona_ubicacion,
        urgencia: form.urgencia,
        descripcion_situacion: form.descripcion_situacion.trim(),
        nombre_temporal: form.nombre_temporal.trim(),
        especie: form.especie,
        raza_mestizaje: form.raza_mestizaje.trim(),
        sexo: form.sexo,
        edad_estimada_meses: edad,
        tamano: form.tamano,
      };
      const fotoTrimmed = form.foto_inicial_url.trim();
      if (fotoTrimmed.length > 0) {
        payload.foto_inicial_url = fotoTrimmed;
      }

      const created = await apiFetch<CrearRescateResponseDTO>('/rescates', {
        method: 'POST',
        body: payload,
      });

      onClose();
      await onSuccess(created);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError({ title: err.message, details: err.details });
      } else {
        setModalError({ title: 'No se pudo registrar el rescate.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Registrar Nuevo Rescate"
      subtitle={subtitle}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmitRescate} className="space-y-4">
        {modalError && (
          <FeedbackBanner
            kind="error"
            title={modalError.title}
            details={modalError.details}
            onClose={() => setModalError(null)}
          />
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="rescate-zona"
              className="block text-xs font-medium text-slate-700"
            >
              Zona de ubicación (SCZ) *
            </label>
            <select
              id="rescate-zona"
              name="zona_ubicacion"
              required
              value={form.zona_ubicacion}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, zona_ubicacion: e.target.value }))
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              {ZONAS_SANTA_CRUZ.map((zona) => (
                <option key={zona} value={zona}>
                  {zona}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rescate-urgencia"
              className="block text-xs font-medium text-slate-700"
            >
              Nivel de urgencia *
            </label>
            <select
              id="rescate-urgencia"
              name="urgencia"
              required
              value={form.urgencia}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  urgencia: e.target.value as UrgenciaRescate,
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              {Object.values(UrgenciaRescate).map((urg) => (
                <option key={urg} value={urg}>
                  {urg}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="rescate-descripcion"
            className="block text-xs font-medium text-slate-700"
          >
            Descripción de la situación *
          </label>
          <textarea
            id="rescate-descripcion"
            name="descripcion_situacion"
            required
            rows={2}
            value={form.descripcion_situacion}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                descripcion_situacion: e.target.value,
              }))
            }
            placeholder="Ej: Cachorro encontrado cerca del mercado con signos de deshidratación..."
            className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="rescate-nombre"
              className="block text-xs font-medium text-slate-700"
            >
              Nombre temporal *
            </label>
            <input
              id="rescate-nombre"
              name="nombre_temporal"
              type="text"
              required
              maxLength={100}
              value={form.nombre_temporal}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, nombre_temporal: e.target.value }))
              }
              placeholder="Ej: Canela"
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label
              htmlFor="rescate-especie"
              className="block text-xs font-medium text-slate-700"
            >
              Especie *
            </label>
            <select
              id="rescate-especie"
              name="especie"
              required
              value={form.especie}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  especie: e.target.value as EspecieAnimal,
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              {Object.values(EspecieAnimal).map((esp) => (
                <option key={esp} value={esp}>
                  {esp}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="rescate-raza"
              className="block text-xs font-medium text-slate-700"
            >
              Raza / Mestizaje *
            </label>
            <input
              id="rescate-raza"
              name="raza_mestizaje"
              type="text"
              required
              maxLength={100}
              value={form.raza_mestizaje}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, raza_mestizaje: e.target.value }))
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label
              htmlFor="rescate-sexo"
              className="block text-xs font-medium text-slate-700"
            >
              Sexo *
            </label>
            <select
              id="rescate-sexo"
              name="sexo"
              required
              value={form.sexo}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  sexo: e.target.value as SexoAnimal,
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              {Object.values(SexoAnimal).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rescate-tamano"
              className="block text-xs font-medium text-slate-700"
            >
              Tamaño *
            </label>
            <select
              id="rescate-tamano"
              name="tamano"
              required
              value={form.tamano}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  tamano: e.target.value as TamanoAnimal,
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              {Object.values(TamanoAnimal).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="rescate-edad"
              className="block text-xs font-medium text-slate-700"
            >
              Edad estimada (meses, 0–360) *
            </label>
            <input
              id="rescate-edad"
              name="edad_estimada_meses"
              type="number"
              required
              min={0}
              max={360}
              value={form.edad_estimada_meses}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  edad_estimada_meses: e.target.value,
                }))
              }
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label
              htmlFor="rescate-foto"
              className="block text-xs font-medium text-slate-700"
            >
              Foto inicial URL (opcional)
            </label>
            <input
              id="rescate-foto"
              name="foto_inicial_url"
              type="url"
              value={form.foto_inicial_url}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  foto_inicial_url: e.target.value,
                }))
              }
              placeholder="https://..."
              className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2 text-xs text-amber-900">
          <Clock className="h-4 w-4 shrink-0 mt-0.5 text-[#F59E0B]" />
          <span>
            Al registrar, <strong>PrioridadRescateContext</strong> calculará el
            SLA operativo y creará el historial inmutable inicial en{' '}
            <strong>EnCuarentena</strong>.
          </span>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <AlertTriangle className="h-4 w-4 animate-pulse" />
                Registrando...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Registrar Rescate
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
