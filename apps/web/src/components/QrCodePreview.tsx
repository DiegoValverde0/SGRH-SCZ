'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodePreview({
  value,
  size = 148,
}: {
  value: string;
  size?: number;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-slate-50 text-xs text-slate-400"
        style={{ width: size, height: size }}
      >
        QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt="Código QR verificable del contrato"
      width={size}
      height={size}
      className="rounded-xl border border-[#E2E8F0] bg-white p-1.5"
    />
  );
}
