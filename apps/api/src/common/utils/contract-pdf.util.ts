export interface ContratoPdfInput {
  readonly numero_contrato: string;
  readonly codigo_unico_animal: string;
  readonly nombre_temporal: string;
  readonly estado_contrato: string;
  readonly fecha_firma_iso: string;
  readonly fecha_entrega_animal: string;
  readonly hash_verificacion_qr: string;
  readonly clausulas_especiales: string | null;
  readonly verificacion_url: string;
}

function escapePdfText(value: string): string {
  // Normaliza acentos/símbolos a Latin-1 imprimible seguro para fuentes Type1 Helvetica
  const normalized = value
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
  return normalized;
}

function wrapLine(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (current.length === 0) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines;
}

/**
 * Genera un documento PDF 1.4 válido sin dependencias externas para descarga
 * del contrato de adopción responsable (RF-12), incluyendo código QR verificable
 * en formato de hash SHA-256 y URL pública sin exponer datos personales (RNF-02).
 */
export function buildContratoAdopcionPdf(input: ContratoPdfInput): Buffer {
  const commands: string[] = [];
  let y = 760;

  const pushText = (
    text: string,
    opts: { bold?: boolean; size?: number; x?: number; gap?: number } = {},
  ) => {
    const font = opts.bold ? '/F2' : '/F1';
    const size = opts.size ?? 11;
    const x = opts.x ?? 54;
    const gap = opts.gap ?? size + 7;
    commands.push(
      `BT ${font} ${size} Tf ${x} ${y} Td (${escapePdfText(text)}) Tj ET`,
    );
    y -= gap;
  };

  pushText('SGRH-SCZ — CONTRATO DE ADOPCION RESPONSABLE', {
    bold: true,
    size: 16,
    gap: 24,
  });
  pushText(
    'Sistema Integral de Gestion de Refugios de Animales — Santa Cruz de la Sierra',
    { size: 10, gap: 20 },
  );

  commands.push('0.5 w 54 ' + (y + 8) + ' m 558 ' + (y + 8) + ' l S');
  y -= 10;

  pushText(`Numero de Contrato: ${input.numero_contrato}`, { bold: true, size: 12, gap: 18 });
  pushText(`Codigo Unico del Animal: ${input.codigo_unico_animal}`, { size: 11 });
  pushText(`Nombre Temporal: ${input.nombre_temporal}`, { size: 11 });
  pushText(`Estado del Contrato: ${input.estado_contrato}`, { size: 11 });
  pushText(`Fecha de Firma: ${input.fecha_firma_iso}`, { size: 11 });
  pushText(`Fecha de Entrega: ${input.fecha_entrega_animal}`, { size: 11, gap: 20 });

  pushText('Compromisos de Bienestar Animal y Seguimiento', {
    bold: true,
    size: 12,
    gap: 18,
  });
  const clausulaBase =
    'El adoptante se compromete a brindar alimentacion, refugio seguro, atencion veterinaria oportuna y permitir los controles de seguimiento post-adopcion a los 30, 90 y 180 dias (o calendario intensivo). El incumplimiento habilita alertas de riesgo y expediente de revocatoria (RN-05).';
  for (const line of wrapLine(clausulaBase, 84)) {
    pushText(line, { size: 10, gap: 14 });
  }

  if (input.clausulas_especiales && input.clausulas_especiales.trim().length > 0) {
    y -= 6;
    pushText('Clausulas Especiales', { bold: true, size: 11, gap: 16 });
    for (const line of wrapLine(input.clausulas_especiales.trim(), 84)) {
      pushText(line, { size: 10, gap: 14 });
    }
  }

  y -= 12;
  commands.push('0.5 w 54 ' + (y + 6) + ' m 558 ' + (y + 6) + ' l S');
  y -= 12;

  pushText('Verificacion Publica de Autenticidad (Sin Datos Personales - RNF-02)', {
    bold: true,
    size: 11,
    gap: 16,
  });
  for (const line of wrapLine(`Hash QR SHA-256: ${input.hash_verificacion_qr}`, 82)) {
    pushText(line, { size: 9, gap: 13 });
  }
  for (const line of wrapLine(`URL de Verificacion: ${input.verificacion_url}`, 82)) {
    pushText(line, { size: 9, gap: 13 });
  }

  const streamContent = commands.join('\n');
  const streamLength = Buffer.byteLength(streamContent, 'latin1');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const offsets: number[] = [0];
  let body = '';
  let currentOffset = Buffer.byteLength(header, 'latin1');
  for (const obj of objects) {
    offsets.push(currentOffset);
    body += obj;
    currentOffset += Buffer.byteLength(obj, 'latin1');
  }

  const xrefStart = currentOffset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer =
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n` +
    `startxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(header + body + xrefLines.join('') + trailer, 'latin1');
}
