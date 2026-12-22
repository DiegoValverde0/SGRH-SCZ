import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import { DomainValidationError, RolUsuario } from '@sgrh/domain';
import {
  ensureObject,
  optionalBoolean,
  optionalEnum,
  requireBoolean,
  requireEnum,
  requireString,
  requireUuid,
} from '../../common/pipes/validation.helpers';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { DatabaseService } from '../../database/database.service';
import { schema } from '../../db';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_COST = 10;

const USER_SAFE_COLUMNS = {
  id: schema.usuario.id,
  nombre_completo: schema.usuario.nombre_completo,
  email: schema.usuario.email,
  rol: schema.usuario.rol,
  activo: schema.usuario.activo,
  creado_en: schema.usuario.creado_en,
  actualizado_en: schema.usuario.actualizado_en,
} as const;

function parseOptionalBooleanQuery(
  raw: string | undefined,
  field: string,
): boolean | undefined {
  if (raw === undefined || raw === '') {
    return undefined;
  }
  if (raw === 'true' || raw === '1') {
    return true;
  }
  if (raw === 'false' || raw === '0') {
    return false;
  }
  throw new DomainValidationError(
    `El parámetro '${field}' debe ser 'true' o 'false'.`,
  );
}

export interface ListarUsuariosQuery {
  readonly rol?: string;
  readonly activo?: string;
}

@Injectable()
export class UsuariosService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async listarUsuarios(query: ListarUsuariosQuery) {
    const rol = optionalEnum(query.rol, RolUsuario, 'rol');
    const activo = parseOptionalBooleanQuery(query.activo, 'activo');

    const conditions: SQL[] = [];
    if (rol !== undefined) {
      conditions.push(eq(schema.usuario.rol, rol));
    }
    if (activo !== undefined) {
      conditions.push(eq(schema.usuario.activo, activo));
    }

    return this.database.db
      .select(USER_SAFE_COLUMNS)
      .from(schema.usuario)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.usuario.creado_en));
  }

  async crearUsuario(rawBody: unknown) {
    const body = ensureObject(rawBody);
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

    const rol = requireEnum(body.rol, RolUsuario, 'rol');
    const activo = optionalBoolean(body, 'activo', true);
    const password_hash = await bcrypt.hash(rawPassword, BCRYPT_COST);

    const [created] = await this.database.db
      .insert(schema.usuario)
      .values({
        nombre_completo,
        email,
        password_hash,
        rol,
        activo,
      })
      .returning(USER_SAFE_COLUMNS);

    return created;
  }

  async actualizarEstado(
    rawId: string,
    rawBody: unknown,
    actor: AuthenticatedUser,
  ) {
    const id = requireUuid(rawId, 'id');
    const body = ensureObject(rawBody);
    const activo = requireBoolean(body, 'activo');

    if (actor.id === id && !activo) {
      throw new DomainValidationError(
        'Un administrador no puede desactivar su propia cuenta.',
      );
    }

    const [updated] = await this.database.db
      .update(schema.usuario)
      .set({
        activo,
        actualizado_en: new Date(),
      })
      .where(eq(schema.usuario.id, id))
      .returning(USER_SAFE_COLUMNS);

    if (!updated) {
      throw new NotFoundException('Usuario no encontrado.');
    }

    return updated;
  }
}
