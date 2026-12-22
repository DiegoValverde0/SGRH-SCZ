'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, ShieldAlert, ShieldCheck, PawPrint } from 'lucide-react';
import { apiFetch, ApiClientError } from '@/lib/api';
import { LoadingState, StatusBadge } from '@/components/UiPrimitives';

interface ContratoPublicoDTO {
  readonly numero_contrato: string;
  readonly codigo_unico_animal: string;
  readonly estado_contrato: string;
  readonly fecha_entrega_animal: string;
  readonly verificado: boolean;
}

export default function VerificarQrPage() {
  const params = useParams<{ hashQr: string }>();
  const [data, setData] = useState<ContratoPublicoDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const hashQr = params?.hashQr;
    if (!hashQr) return;
    let active = true;
    apiFetch<ContratoPublicoDTO>(`/contratos/verificar/${encodeURIComponent(hashQr)}`, {
      auth: false,
    })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : 'No se pudo verificar el contrato.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params?.hashQr]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D9488] text-white">
            <PawPrint className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold text-slate-900">SGRH-SCZ</p>
            <p className="text-xs text-slate-500">Verificación Pública QR</p>
          </div>
        </div>

        <div className="card-surface p-6">
          {loading ? (
            <LoadingState label="Validando autenticidad del contrato..." />
          ) : error || !data ? (
            <div className="flex flex-col items-center text-center py-4">
              <div className="rounded-full bg-red-50 p-3 text-[#EF4444]">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <h1 className="mt-3 text-base font-bold text-slate-900">
                Contrato no encontrado
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                {error || 'El código QR no corresponde a un contrato registrado.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-emerald-900">
                    Contrato Auténtico Verificado
                  </p>
                  <p className="text-xs text-emerald-700">
                    Emitido por la red SGRH-SCZ
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#E2E8F0] text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500">N.º de contrato</dt>
                  <dd className="font-semibold text-slate-900">{data.numero_contrato}</dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500">Código del animal</dt>
                  <dd className="font-mono font-semibold text-[#0D9488]">
                    {data.codigo_unico_animal}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500">Fecha de entrega</dt>
                  <dd className="font-medium text-slate-900">
                    {data.fecha_entrega_animal}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500">Estado de vigencia</dt>
                  <dd>
                    <StatusBadge status={data.estado_contrato} />
                  </dd>
                </div>
              </dl>

              <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-[#E2E8F0] p-3 text-[11px] text-slate-500">
                <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
                <span>
                  Protección de datos (<strong>RNF-02</strong>): esta vista pública oculta deliberadamente cédula de identidad, dirección exacta y teléfono del adoptante.
                </span>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400">
          <Link href="/login" className="hover:text-[#0D9488] underline">
            Ir al portal operativo
          </Link>
        </p>
      </div>
    </div>
  );
}
