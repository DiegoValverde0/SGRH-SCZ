import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import {
  DomainValidationError,
  EspecieAnimal,
  TipoRequisitoSanitario,
} from '@sgrh/domain';
import {
  ensureObject,
  optionalBoolean,
  optionalEnum,
  requireBoolean,
  requireEnum,
  requireIntegerInRange,
  requireString,
  requireUuid,
} from '../../common/pipes/validation.helpers';
import { DatabaseService } from '../../database/database.service';
import { schema } from '../../db';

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

export interface ListarVeterinariasQuery {
  readonly convenio_activo?: string;
}

export interface ListarProtocolosQuery {
  readonly especie?: string;
}

@Injectable()
export class CatalogosService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async listarVeterinarias(query: ListarVeterinariasQuery) {
    const convenio_activo = parseOptionalBooleanQuery(
      query.convenio_activo,
      'convenio_activo',
    );

    return this.database.db
      .select()
      .from(schema.veterinariaAliada)
      .where(
        convenio_activo !== undefined
          ? eq(schema.veterinariaAliada.convenio_activo, convenio_activo)
          : undefined,
      )
      .orderBy(asc(schema.veterinariaAliada.nombre_clinica));
  }

  async crearVeterinaria(rawBody: unknown) {
    const body = ensureObject(rawBody);
    const nombre_clinica = requireString(body, 'nombre_clinica', 150);
    const nit_registro = requireString(body, 'nit_registro', 40);
    const direccion = requireString(body, 'direccion', 250);
    const telefono_emergencia = requireString(body, 'telefono_emergencia', 30);
    const convenio_activo = optionalBoolean(body, 'convenio_activo', true);

    const [created] = await this.database.db
      .insert(schema.veterinariaAliada)
      .values({
        nombre_clinica,
        nit_registro,
        direccion,
        telefono_emergencia,
        convenio_activo,
      })
      .returning();

    return created;
  }

  async actualizarVeterinaria(rawId: string, rawBody: unknown) {
    const id = requireUuid(rawId, 'id');
    const body = ensureObject(rawBody);

    const updates: Partial<typeof schema.veterinariaAliada.$inferInsert> = {};
    if (body.nombre_clinica !== undefined) {
      updates.nombre_clinica = requireString(body, 'nombre_clinica', 150);
    }
    if (body.nit_registro !== undefined) {
      updates.nit_registro = requireString(body, 'nit_registro', 40);
    }
    if (body.direccion !== undefined) {
      updates.direccion = requireString(body, 'direccion', 250);
    }
    if (body.telefono_emergencia !== undefined) {
      updates.telefono_emergencia = requireString(
        body,
        'telefono_emergencia',
        30,
      );
    }
    if (body.convenio_activo !== undefined) {
      updates.convenio_activo = requireBoolean(body, 'convenio_activo');
    }

    if (Object.keys(updates).length === 0) {
      throw new DomainValidationError(
        'Debe proporcionar al menos un campo para actualizar la veterinaria.',
      );
    }

    const [updated] = await this.database.db
      .update(schema.veterinariaAliada)
      .set({
        ...updates,
        actualizado_en: new Date(),
      })
      .where(eq(schema.veterinariaAliada.id, id))
      .returning();

    if (!updated) {
      throw new NotFoundException('Veterinaria aliada no encontrada.');
    }

    return updated;
  }

  async listarProtocolos(query: ListarProtocolosQuery) {
    const especie = optionalEnum(query.especie, EspecieAnimal, 'especie');

    return this.database.db
      .select()
      .from(schema.protocoloSanitarioEspecie)
      .where(
        especie !== undefined
          ? eq(schema.protocoloSanitarioEspecie.especie, especie)
          : undefined,
      )
      .orderBy(
        asc(schema.protocoloSanitarioEspecie.especie),
        asc(schema.protocoloSanitarioEspecie.orden_secuencia),
      );
  }

  async crearProtocolo(rawBody: unknown) {
    const body = ensureObject(rawBody);
    const especie = requireEnum(body.especie, EspecieAnimal, 'especie');
    const nombre_requisito = requireString(body, 'nombre_requisito', 120);
    const tipo_requisito = requireEnum(
      body.tipo_requisito,
      TipoRequisitoSanitario,
      'tipo_requisito',
    );
    const edad_minima_meses =
      body.edad_minima_meses === undefined || body.edad_minima_meses === null
        ? 0
        : requireIntegerInRange(body, 'edad_minima_meses', 0, 360);
    const es_obligatorio_adopcion = optionalBoolean(
      body,
      'es_obligatorio_adopcion',
      true,
    );
    const orden_secuencia = requireIntegerInRange(
      body,
      'orden_secuencia',
      1,
      1000,
    );

    const [created] = await this.database.db
      .insert(schema.protocoloSanitarioEspecie)
      .values({
        especie,
        nombre_requisito,
        tipo_requisito,
        edad_minima_meses,
        es_obligatorio_adopcion,
        orden_secuencia,
      })
      .returning();

    return created;
  }

  async actualizarProtocolo(rawId: string, rawBody: unknown) {
    const id = requireUuid(rawId, 'id');
    const body = ensureObject(rawBody);

    const updates: Partial<typeof schema.protocoloSanitarioEspecie.$inferInsert> =
      {};
    if (body.especie !== undefined) {
      updates.especie = requireEnum(body.especie, EspecieAnimal, 'especie');
    }
    if (body.nombre_requisito !== undefined) {
      updates.nombre_requisito = requireString(body, 'nombre_requisito', 120);
    }
    if (body.tipo_requisito !== undefined) {
      updates.tipo_requisito = requireEnum(
        body.tipo_requisito,
        TipoRequisitoSanitario,
        'tipo_requisito',
      );
    }
    if (body.edad_minima_meses !== undefined) {
      updates.edad_minima_meses = requireIntegerInRange(
        body,
        'edad_minima_meses',
        0,
        360,
      );
    }
    if (body.es_obligatorio_adopcion !== undefined) {
      updates.es_obligatorio_adopcion = requireBoolean(
        body,
        'es_obligatorio_adopcion',
      );
    }
    if (body.orden_secuencia !== undefined) {
      updates.orden_secuencia = requireIntegerInRange(
        body,
        'orden_secuencia',
        1,
        1000,
      );
    }

    if (Object.keys(updates).length === 0) {
      throw new DomainValidationError(
        'Debe proporcionar al menos un campo para actualizar el protocolo sanitario.',
      );
    }

    const [updated] = await this.database.db
      .update(schema.protocoloSanitarioEspecie)
      .set({
        ...updates,
        actualizado_en: new Date(),
      })
      .where(eq(schema.protocoloSanitarioEspecie.id, id))
      .returning();

    if (!updated) {
      throw new NotFoundException('Protocolo sanitario no encontrado.');
    }

    return updated;
  }
}
