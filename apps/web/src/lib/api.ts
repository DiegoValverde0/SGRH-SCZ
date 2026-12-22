import type { RolUsuario } from '@sgrh/domain';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ||
  'http://localhost:3001/api';

const TOKEN_STORAGE_KEY = 'sgrh_scz_token';

export interface AuthUserDTO {
  readonly id: string;
  readonly nombre_completo: string;
  readonly email: string;
  readonly rol: RolUsuario;
  readonly activo: boolean;
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code?: string,
    readonly details?: readonly string[],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
  } = {},
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = {};

  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError(
      `No se pudo conectar con la API local (${API_BASE_URL}). Verifica que el backend esté iniciado.`,
      0,
      'NETWORK_ERROR',
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { message: text };
    }
  }

  if (!response.ok) {
    const rec =
      payload && typeof payload === 'object'
        ? (payload as Record<string, unknown>)
        : {};
    const msg =
      typeof rec.message === 'string'
        ? rec.message
        : `Error HTTP ${response.status}`;
    const code = typeof rec.code === 'string' ? rec.code : undefined;
    const details = Array.isArray(rec.details)
      ? rec.details.filter((d): d is string => typeof d === 'string')
      : undefined;
    throw new ApiClientError(msg, response.status, code, details);
  }

  return payload as T;
}

export function isSafeHttpUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function downloadContratoPdf(
  contratoId: string,
  numeroContrato: string,
): Promise<void> {
  const token = getStoredToken();
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/contratos/${contratoId}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new ApiClientError(
      `No se pudo conectar con la API local (${API_BASE_URL}). Verifica que el backend esté iniciado.`,
      0,
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    let msg = 'No se pudo descargar el PDF del contrato.';
    let code: string | undefined;
    try {
      const text = await response.text();
      if (text.length > 0) {
        const parsed: unknown = JSON.parse(text);
        if (parsed && typeof parsed === 'object') {
          const rec = parsed as Record<string, unknown>;
          if (typeof rec.message === 'string' && rec.message.trim().length > 0) {
            msg = rec.message;
          }
          if (typeof rec.code === 'string') {
            code = rec.code;
          }
        }
      }
    } catch {
      // Ignorar errores de parseo en respuesta de error
    }
    throw new ApiClientError(msg, response.status, code);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `contrato-${numeroContrato}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
