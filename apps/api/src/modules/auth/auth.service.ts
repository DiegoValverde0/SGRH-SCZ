import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';
import {
  DomainValidationError,
  RolUsuario,
} from '@sgrh/domain';
import {
  ensureObject,
  optionalString,
  requireDateOnly,
  requireString,
} from '../../common/pipes/validation.helpers';
import { DatabaseService } from '../../database/database.service';
import { schema } from '../../db';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';

const TOKEN_EXPIRES_IN_SECONDS = 8 * 60 * 60; // 8h
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_COST = 10;
const MIN_POSTULANTE_AGE = 21;
const VALID_ROLES: readonly string[] = Object.values(RolUsuario);

interface TokenHeader {
  readonly alg: string;
  readonly typ: string;
}

interface TokenPayload {
  readonly sub: string;
  readonly email: string;
  readonly rol: RolUsuario;
  readonly nombre_completo: string;
  readonly iat: number;
  readonly exp: number;
}

export interface UserProfile {
  readonly id: string;
  readonly nombre_completo: string;
  readonly email: string;
  readonly rol: RolUsuario;
  readonly activo: boolean;
}

export interface LoginResponse {
  readonly access_token: string;
  readonly token_type: 'Bearer';
  readonly expires_in: number;
  readonly user: UserProfile;
}

export interface RegisterPostulanteResponse {
  readonly user: UserProfile;
  readonly postulante: typeof schema.postulanteAdoptante.$inferSelect;
}

function validateAndParseIsoDateOnly(
  value: string,
  field: string,
): { year: number; month: number; day: number } {
  const parts = value.split('-').map((p) => Number.parseInt(p, 10));
  const [year, month, day] = parts;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new DomainValidationError(
      `El campo '${field}' no corresponde a una fecha válida.`,
    );
  }
  return { year, month, day };
}

function calculateAgeUtc(
  birth: { year: number; month: number; day: number },
  now = new Date(),
): number {
  let age = now.getUTCFullYear() - birth.year;
  const currentMonth = now.getUTCMonth() + 1;
  const currentDay = now.getUTCDate();
  if (
    currentMonth < birth.month ||
    (currentMonth === birth.month && currentDay < birth.day)
  ) {
    age -= 1;
  }
  return age;
}

function encodeBase64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodeBase64UrlJson(segment: string): unknown {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json) as unknown;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class AuthService {
  private readonly tokenSecret: string;

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    const configuredSecret = process.env.AUTH_TOKEN_SECRET?.trim();
    if (configuredSecret && configuredSecret.length > 0) {
      this.tokenSecret = configuredSecret;
    } else if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'La variable de entorno AUTH_TOKEN_SECRET es obligatoria en producción.',
      );
    } else {
      this.tokenSecret = randomBytes(32).toString('hex');
    }
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    const [found] = await this.database.db
      .select({
        id: schema.usuario.id,
        nombre_completo: schema.usuario.nombre_completo,
        email: schema.usuario.email,
        password_hash: schema.usuario.password_hash,
        rol: schema.usuario.rol,
        activo: schema.usuario.activo,
      })
      .from(schema.usuario)
      .where(eq(schema.usuario.email, normalizedEmail))
      .limit(1);

    if (!found || !found.activo) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const passwordMatches = await bcrypt.compare(password, found.password_hash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const user: UserProfile = {
      id: found.id,
      nombre_completo: found.nombre_completo,
      email: found.email,
      rol: found.rol,
      activo: found.activo,
    };

    const access_token = this.signToken(user);
    return {
      access_token,
      token_type: 'Bearer',
      expires_in: TOKEN_EXPIRES_IN_SECONDS,
      user,
    };
  }

  async registerPostulante(
    rawBody: unknown,
  ): Promise<RegisterPostulanteResponse> {
    const body = ensureObject(rawBody);

    if (
      body.rol !== undefined &&
      body.rol !== null &&
      body.rol !== RolUsuario.PostulanteAdoptante
    ) {
      throw new DomainValidationError(
        'El registro público está restringido exclusivamente al rol PostulanteAdoptante.',
      );
    }

    const nombre_completo = requireString(body, 'nombre_completo', 150);
    const email = requireString(body, 'email', 180).toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      throw new DomainValidationError("El campo 'email' no tiene un formato válido.");
    }

    const rawPassword = body.password;
    if (
      typeof rawPassword !== 'string' ||
      rawPassword.length < 8 ||
      rawPassword.length > 256
    ) {
      throw new DomainValidationError(
        "El campo 'password' debe tener entre 8 y 256 caracteres.",
      );
    }

    const ci_documento = requireString(body, 'ci_documento', 30);
    const fecha_nacimiento = requireDateOnly(body, 'fecha_nacimiento');
    const parsedBirth = validateAndParseIsoDateOnly(
      fecha_nacimiento,
      'fecha_nacimiento',
    );
    if (calculateAgeUtc(parsedBirth) < MIN_POSTULANTE_AGE) {
      throw new DomainValidationError(
        `El postulante debe tener al menos ${MIN_POSTULANTE_AGE} años de edad.`,
      );
    }

    const ocupacion = requireString(body, 'ocupacion', 120);
    const direccion_domicilio = requireString(body, 'direccion_domicilio', 250);
    const zona_ciudad = requireString(body, 'zona_ciudad', 120);
    const telefono_contacto = optionalString(body, 'telefono_contacto', 30);

    const password_hash = await bcrypt.hash(rawPassword, BCRYPT_COST);

    return this.database.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(schema.usuario)
        .values({
          nombre_completo,
          email,
          password_hash,
          rol: RolUsuario.PostulanteAdoptante,
          activo: true,
        })
        .returning({
          id: schema.usuario.id,
          nombre_completo: schema.usuario.nombre_completo,
          email: schema.usuario.email,
          rol: schema.usuario.rol,
          activo: schema.usuario.activo,
        });

      const [postulante] = await tx
        .insert(schema.postulanteAdoptante)
        .values({
          usuario_id: user.id,
          ci_documento,
          fecha_nacimiento,
          ocupacion,
          direccion_domicilio,
          zona_ciudad,
          telefono_contacto,
        })
        .returning();

      return { user, postulante };
    });
  }

  verifyToken(token: string): AuthenticatedUser {
    if (typeof token !== 'string' || token.trim().length === 0) {
      throw new UnauthorizedException('Token inválido o ausente.');
    }

    const segments = token.split('.');
    if (segments.length !== 3) {
      throw new UnauthorizedException('Formato de token inválido.');
    }

    const [headerB64, payloadB64, signatureB64] = segments;
    if (
      !headerB64 ||
      !payloadB64 ||
      !signatureB64 ||
      !BASE64URL_REGEX.test(headerB64) ||
      !BASE64URL_REGEX.test(payloadB64) ||
      !BASE64URL_REGEX.test(signatureB64)
    ) {
      throw new UnauthorizedException('Formato de token inválido.');
    }

    const expectedSig = this.computeSignature(`${headerB64}.${payloadB64}`);
    const receivedSig = Buffer.from(signatureB64, 'base64url');
    if (
      expectedSig.length !== receivedSig.length ||
      !timingSafeEqual(expectedSig, receivedSig)
    ) {
      throw new UnauthorizedException('Firma de token inválida.');
    }

    let parsedHeader: unknown;
    let parsedPayload: unknown;
    try {
      parsedHeader = decodeBase64UrlJson(headerB64);
      parsedPayload = decodeBase64UrlJson(payloadB64);
    } catch {
      throw new UnauthorizedException('Contenido de token inválido.');
    }

    if (!this.isValidHeader(parsedHeader) || !this.isValidPayload(parsedPayload)) {
      throw new UnauthorizedException('Claims de token inválidos.');
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (parsedPayload.exp <= nowSeconds) {
      throw new UnauthorizedException('Token expirado.');
    }

    return {
      id: parsedPayload.sub,
      email: parsedPayload.email,
      nombre_completo: parsedPayload.nombre_completo,
      rol: parsedPayload.rol,
    };
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const [user] = await this.database.db
      .select({
        id: schema.usuario.id,
        nombre_completo: schema.usuario.nombre_completo,
        email: schema.usuario.email,
        rol: schema.usuario.rol,
        activo: schema.usuario.activo,
      })
      .from(schema.usuario)
      .where(eq(schema.usuario.id, userId))
      .limit(1);

    if (!user || !user.activo) {
      throw new UnauthorizedException('Usuario no encontrado o inactivo.');
    }

    return user;
  }

  private signToken(user: UserProfile): string {
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + TOKEN_EXPIRES_IN_SECONDS;
    const header: TokenHeader = { alg: 'HS256', typ: 'JWT' };
    const payload: TokenPayload = {
      sub: user.id,
      email: user.email,
      rol: user.rol,
      nombre_completo: user.nombre_completo,
      iat,
      exp,
    };

    const signingInput = `${encodeBase64UrlJson(header)}.${encodeBase64UrlJson(payload)}`;
    const signature = this.computeSignature(signingInput).toString('base64url');
    return `${signingInput}.${signature}`;
  }

  private computeSignature(signingInput: string): Buffer {
    return createHmac('sha256', this.tokenSecret)
      .update(signingInput, 'utf8')
      .digest();
  }

  private isValidHeader(value: unknown): value is TokenHeader {
    return (
      isObjectRecord(value) &&
      value.alg === 'HS256' &&
      value.typ === 'JWT'
    );
  }

  private isValidPayload(value: unknown): value is TokenPayload {
    if (!isObjectRecord(value)) {
      return false;
    }
    return (
      typeof value.sub === 'string' &&
      value.sub.length > 0 &&
      typeof value.email === 'string' &&
      value.email.length > 0 &&
      typeof value.nombre_completo === 'string' &&
      value.nombre_completo.length > 0 &&
      typeof value.rol === 'string' &&
      VALID_ROLES.includes(value.rol) &&
      typeof value.iat === 'number' &&
      Number.isFinite(value.iat) &&
      typeof value.exp === 'number' &&
      Number.isFinite(value.exp)
    );
  }
}
