import { DomainValidationError } from '@sgrh/domain';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function ensureObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new DomainValidationError('El cuerpo de la solicitud debe ser un objeto JSON.');
  }
  return body as Record<string, unknown>;
}

export function requireString(
  obj: Record<string, unknown>,
  field: string,
  maxLength = 500,
): string {
  const value = obj[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainValidationError(`El campo '${field}' es obligatorio.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new DomainValidationError(
      `El campo '${field}' no puede superar ${maxLength} caracteres.`,
    );
  }
  return trimmed;
}

export function optionalString(
  obj: Record<string, unknown>,
  field: string,
  maxLength = 2000,
): string | null {
  const value = obj[field];
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new DomainValidationError(`El campo '${field}' debe ser texto.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new DomainValidationError(
      `El campo '${field}' no puede superar ${maxLength} caracteres.`,
    );
  }
  return trimmed.length === 0 ? null : trimmed;
}

export function requireUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_REGEX.test(value)) {
    throw new DomainValidationError(`El identificador '${field}' debe ser un UUID válido.`);
  }
  return value;
}

export function requireBoolean(
  obj: Record<string, unknown>,
  field: string,
): boolean {
  const value = obj[field];
  if (typeof value !== 'boolean') {
    throw new DomainValidationError(`El campo '${field}' debe ser booleano.`);
  }
  return value;
}

export function optionalBoolean(
  obj: Record<string, unknown>,
  field: string,
  defaultValue = false,
): boolean {
  const value = obj[field];
  if (value === undefined || value === null) {
    return defaultValue;
  }
  if (typeof value !== 'boolean') {
    throw new DomainValidationError(`El campo '${field}' debe ser booleano.`);
  }
  return value;
}

export function requireIntegerInRange(
  obj: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
): number {
  const value = obj[field];
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new DomainValidationError(
      `El campo '${field}' debe ser un entero entre ${min} y ${max}.`,
    );
  }
  return value;
}

export function requireNumberMin(
  obj: Record<string, unknown>,
  field: string,
  min: number,
): number {
  const value = obj[field];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) {
    throw new DomainValidationError(
      `El campo '${field}' debe ser un número mayor o igual a ${min}.`,
    );
  }
  return value;
}

export function requireEnum<T extends string>(
  value: unknown,
  enumObj: Record<string, T>,
  field: string,
): T {
  const allowed = Object.values(enumObj);
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new DomainValidationError(
      `El campo '${field}' debe ser uno de: ${allowed.join(', ')}.`,
    );
  }
  return value as T;
}

export function optionalEnum<T extends string>(
  value: unknown,
  enumObj: Record<string, T>,
  field: string,
): T | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  return requireEnum(value, enumObj, field);
}

export function requireDate(obj: Record<string, unknown>, field: string): Date {
  const value = obj[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainValidationError(`El campo '${field}' debe ser una fecha ISO válida.`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new DomainValidationError(`El campo '${field}' no es una fecha válida.`);
  }
  return date;
}

export function optionalDate(
  obj: Record<string, unknown>,
  field: string,
): Date | null {
  const value = obj[field];
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return requireDate(obj, field);
}

export function requireDateOnly(
  obj: Record<string, unknown>,
  field: string,
): string {
  const value = requireString(obj, field, 10);
  if (!ISO_DATE_ONLY_REGEX.test(value)) {
    throw new DomainValidationError(
      `El campo '${field}' debe tener formato YYYY-MM-DD.`,
    );
  }
  return value;
}

export function optionalDateOnly(
  obj: Record<string, unknown>,
  field: string,
): string | null {
  const value = obj[field];
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return requireDateOnly(obj, field);
}

export function optionalSafeUrl(
  obj: Record<string, unknown>,
  field: string,
  maxLength = 500,
): string | null {
  const value = optionalString(obj, field, maxLength);
  if (value === null) {
    return null;
  }
  if (/^(javascript|data|vbscript):/i.test(value)) {
    throw new DomainValidationError(
      `El campo '${field}' contiene un esquema de URL no permitido.`,
    );
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new DomainValidationError(
        `El campo '${field}' debe utilizar http:// o https://.`,
      );
    }
  } catch (err) {
    if (err instanceof DomainValidationError) {
      throw err;
    }
    throw new DomainValidationError(`El campo '${field}' debe ser una URL válida.`);
  }
  return value;
}
