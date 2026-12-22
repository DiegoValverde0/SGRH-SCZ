import { randomInt } from 'node:crypto';

export function formatCorrelativo(
  prefix: string,
  year: number,
  sequence: number,
): string {
  return `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
}

export function generateUniqueCorrelativo(
  prefix: string,
  year = new Date().getUTCFullYear(),
): string {
  const num = randomInt(1000, 999999);
  return `${prefix}-${year}-${String(num).padStart(4, '0')}`;
}
