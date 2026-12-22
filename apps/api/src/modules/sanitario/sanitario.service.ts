import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import {
  ConcurrencyConflictError,
  DomainValidationError,
  EstadoAnimal,
  EstadoProcedimientoEsterilizacion,
  EsterilizacionPolicyContext,
  ProtocoloEspecieContext,
  validarEmisionAltaMedica,
} from '@sgrh/domain';
import {
  ensureObject,
  optionalDate,
  optionalDateOnly,
  optionalString,
  requireEnum,
  requireString,
  requireUuid,
} from '../../common/pipes/validation.helpers';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateUniqueCorrelativo } from '../../common/utils/code-generator.util';
import { DatabaseService } from '../../database/database.service';
import { schema } from '../../db';
import {
  ESTERILIZACION_POLICY_CONTEXT,
  PROTOCOLO_ESPECIE_CONTEXT,
} from '../strategies/strategy-tokens';

@Injectable()
export class SanitarioService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ESTERILIZACION_POLICY_CONTEXT)
    private readonly esterilizacionContext: EsterilizacionPolicyContext,
    @Inject(PROTOCOLO_ESPECIE_CONTEXT)
    private readonly protocoloEspecieContext: ProtocoloEspecieContext,
  ) {}

  async obtenerProtocoloAnimal(rawAnimalId: string) {
    const animalId = requireUuid(rawAnimalId, 'id');

    const [animal] = await this.database.db
      .select()
      .from(schema.animalRescatado)
      .where(
        and(
          eq(schema.animalRescatado.id, animalId),
          isNull(schema.animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }

    const [protocolos, aplicaciones, esterilizaciones, altas] =
      await Promise.all([
        this.database.db
          .select()
          .from(schema.protocoloSanitarioEspecie)
          .where(eq(schema.protocoloSanitarioEspecie.especie, animal.especie))
          .orderBy(asc(schema.protocoloSanitarioEspecie.orden_secuencia)),
        this.database.db
          .select()
          .from(schema.aplicacionVacunaTratamiento)
          .where(
            and(
              eq(schema.aplicacionVacunaTratamiento.animal_id, animalId),
              isNull(schema.aplicacionVacunaTratamiento.eliminado_en),
            ),
          )
          .orderBy(desc(schema.aplicacionVacunaTratamiento.fecha_aplicacion)),
        this.database.db
          .select()
          .from(schema.registroEsterilizacion)
          .where(eq(schema.registroEsterilizacion.animal_id, animalId))
          .limit(1),
        this.database.db
          .select()
          .from(schema.altaMedicaAdopcion)
          .where(eq(schema.altaMedicaAdopcion.animal_id, animalId))
          .limit(1),
      ]);

    const strategy = this.protocoloEspecieContext.resolve(animal.especie);
    const aplicadosIds = new Set(aplicaciones.map((app) => app.protocolo_id));

    const requisitosAplicables = strategy
      .filtrarRequisitosAplicables(protocolos, animal.edad_estimada_meses)
      .map((item) => ({
        ...item,
        cumplido: aplicadosIds.has(item.id),
      }));

    const obligatoriosNoQuirurgicos = strategy
      .obtenerObligatoriosNoQuirurgicos(protocolos, animal.edad_estimada_meses)
      .map((item) => ({
        ...item,
        cumplido: aplicadosIds.has(item.id),
      }));

    return {
      animal_id: animal.id,
      especie: animal.especie,
      edad_estimada_meses: animal.edad_estimada_meses,
      estado_actual: animal.estado_actual,
      requisitos_aplicables: requisitosAplicables,
      obligatorios_no_quirurgicos: obligatoriosNoQuirurgicos,
      aplicaciones,
      registro_esterilizacion: esterilizaciones[0] ?? null,
      alta_medica: altas[0] ?? null,
    };
  }

  async registrarVacuna(
    rawAnimalId: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ) {
    const animalId = requireUuid(rawAnimalId, 'id');
    const body = ensureObject(rawBody);

    const protocoloId = requireUuid(body.protocolo_id, 'protocolo_id');
    const veterinariaId = requireUuid(body.veterinaria_id, 'veterinaria_id');
    const fecha_aplicacion =
      optionalDate(body, 'fecha_aplicacion') ?? new Date();
    const fecha_proxima_dosis = optionalDate(body, 'fecha_proxima_dosis');
    const lote_producto = optionalString(body, 'lote_producto', 80);
    const observaciones = optionalString(body, 'observaciones', 4000);

    const [[animal], [protocolo], [veterinaria]] = await Promise.all([
      this.database.db
        .select({
          id: schema.animalRescatado.id,
          especie: schema.animalRescatado.especie,
        })
        .from(schema.animalRescatado)
        .where(
          and(
            eq(schema.animalRescatado.id, animalId),
            isNull(schema.animalRescatado.eliminado_en),
          ),
        )
        .limit(1),
      this.database.db
        .select()
        .from(schema.protocoloSanitarioEspecie)
        .where(eq(schema.protocoloSanitarioEspecie.id, protocoloId))
        .limit(1),
      this.database.db
        .select({ id: schema.veterinariaAliada.id })
        .from(schema.veterinariaAliada)
        .where(eq(schema.veterinariaAliada.id, veterinariaId))
        .limit(1),
    ]);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }
    if (!protocolo) {
      throw new NotFoundException('Protocolo sanitario no encontrado.');
    }
    if (protocolo.especie !== animal.especie) {
      throw new DomainValidationError(
        `El protocolo '${protocolo.nombre_requisito}' aplica a ${protocolo.especie} y el animal es ${animal.especie}.`,
      );
    }
    if (!veterinaria) {
      throw new NotFoundException('Veterinaria aliada no encontrada.');
    }

    const [aplicacion] = await this.database.db
      .insert(schema.aplicacionVacunaTratamiento)
      .values({
        animal_id: animalId,
        protocolo_id: protocoloId,
        veterinaria_id: veterinariaId,
        veterinario_usuario_id: user.id,
        fecha_aplicacion,
        fecha_proxima_dosis,
        lote_producto,
        observaciones,
      })
      .returning();

    return aplicacion;
  }

  async registrarEsterilizacion(
    rawAnimalId: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ) {
    const animalId = requireUuid(rawAnimalId, 'id');
    const body = ensureObject(rawBody);

    const veterinariaId = requireUuid(body.veterinaria_id, 'veterinaria_id');
    const estado_procedimiento = requireEnum(
      body.estado_procedimiento,
      EstadoProcedimientoEsterilizacion,
      'estado_procedimiento',
    );
    const fecha_cirugia = optionalDate(body, 'fecha_cirugia');
    const motivo_exencion_temporal = optionalString(
      body,
      'motivo_exencion_temporal',
      4000,
    );
    const fecha_compromiso_diferido = optionalDateOnly(
      body,
      'fecha_compromiso_diferido',
    );

    const [[animal], [veterinaria]] = await Promise.all([
      this.database.db
        .select({
          id: schema.animalRescatado.id,
          edad_estimada_meses: schema.animalRescatado.edad_estimada_meses,
        })
        .from(schema.animalRescatado)
        .where(
          and(
            eq(schema.animalRescatado.id, animalId),
            isNull(schema.animalRescatado.eliminado_en),
          ),
        )
        .limit(1),
      this.database.db
        .select({ id: schema.veterinariaAliada.id })
        .from(schema.veterinariaAliada)
        .where(eq(schema.veterinariaAliada.id, veterinariaId))
        .limit(1),
    ]);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }
    if (!veterinaria) {
      throw new NotFoundException('Veterinaria aliada no encontrada.');
    }

    const errores = this.esterilizacionContext.validate(
      animal.edad_estimada_meses,
      {
        estado_procedimiento,
        fecha_cirugia,
        motivo_exencion_temporal,
        fecha_compromiso_diferido,
      },
    );
    if (errores.length > 0) {
      throw new DomainValidationError(errores[0], errores);
    }

    const [registro] = await this.database.db
      .insert(schema.registroEsterilizacion)
      .values({
        animal_id: animalId,
        veterinaria_id: veterinariaId,
        veterinario_usuario_id: user.id,
        fecha_cirugia,
        estado_procedimiento,
        motivo_exencion_temporal,
        fecha_compromiso_diferido,
      })
      .onConflictDoUpdate({
        target: schema.registroEsterilizacion.animal_id,
        set: {
          veterinaria_id: veterinariaId,
          veterinario_usuario_id: user.id,
          fecha_cirugia,
          estado_procedimiento,
          motivo_exencion_temporal,
          fecha_compromiso_diferido,
          actualizado_en: new Date(),
        },
      })
      .returning();

    return registro;
  }

  async emitirAltaMedica(
    rawAnimalId: string,
    rawBody: unknown,
    user: AuthenticatedUser,
  ) {
    const animalId = requireUuid(rawAnimalId, 'id');
    const body =
      rawBody === undefined || rawBody === null ? {} : ensureObject(rawBody);
    const observaciones_finales = optionalString(
      body,
      'observaciones_finales',
      4000,
    );

    return this.database.db.transaction(async (tx) => {
      const [animal] = await tx
        .select()
        .from(schema.animalRescatado)
        .where(
          and(
            eq(schema.animalRescatado.id, animalId),
            isNull(schema.animalRescatado.eliminado_en),
          ),
        )
        .limit(1);

      if (!animal) {
        throw new NotFoundException('Animal no encontrado.');
      }

      const [protocolos, aplicaciones, esterilizaciones, altasExistentes] =
        await Promise.all([
          tx
            .select()
            .from(schema.protocoloSanitarioEspecie)
            .where(eq(schema.protocoloSanitarioEspecie.especie, animal.especie)),
          tx
            .select({
              protocolo_id: schema.aplicacionVacunaTratamiento.protocolo_id,
            })
            .from(schema.aplicacionVacunaTratamiento)
            .where(
              and(
                eq(schema.aplicacionVacunaTratamiento.animal_id, animalId),
                isNull(schema.aplicacionVacunaTratamiento.eliminado_en),
              ),
            ),
          tx
            .select()
            .from(schema.registroEsterilizacion)
            .where(eq(schema.registroEsterilizacion.animal_id, animalId))
            .limit(1),
          tx
            .select()
            .from(schema.altaMedicaAdopcion)
            .where(eq(schema.altaMedicaAdopcion.animal_id, animalId))
            .limit(1),
        ]);

      const obligatorios = this.protocoloEspecieContext
        .resolve(animal.especie)
        .obtenerObligatoriosNoQuirurgicos(
          protocolos,
          animal.edad_estimada_meses,
        );

      validarEmisionAltaMedica(
        {
          estado_actual: animal.estado_actual,
          edad_estimada_meses: animal.edad_estimada_meses,
          requisitos_obligatorios_ids: obligatorios.map((req) => req.id),
          requisitos_aplicados_ids: aplicaciones.map((app) => app.protocolo_id),
          registro_esterilizacion: esterilizaciones[0] ?? null,
        },
        this.esterilizacionContext,
      );

      const existente = altasExistentes[0];
      if (existente && existente.vigente) {
        throw new ConcurrencyConflictError(
          'El animal ya posee un alta médica vigente.',
        );
      }

      const now = new Date();
      const codigoCertificado = generateUniqueCorrelativo('CERT');
      const [altaMedica] = existente
        ? await tx
            .update(schema.altaMedicaAdopcion)
            .set({
              veterinario_usuario_id: user.id,
              fecha_emision: now,
              codigo_certificado_sanitario: codigoCertificado,
              vigente: true,
              observaciones_finales,
              actualizado_en: now,
            })
            .where(eq(schema.altaMedicaAdopcion.id, existente.id))
            .returning()
        : await tx
            .insert(schema.altaMedicaAdopcion)
            .values({
              animal_id: animalId,
              veterinario_usuario_id: user.id,
              fecha_emision: now,
              codigo_certificado_sanitario: codigoCertificado,
              vigente: true,
              observaciones_finales,
            })
            .returning();

      const [updatedAnimal] = await tx
        .update(schema.animalRescatado)
        .set({
          estado_actual: EstadoAnimal.ListoParaAdopcion,
          version: sql`${schema.animalRescatado.version} + 1`,
          actualizado_en: now,
        })
        .where(
          and(
            eq(schema.animalRescatado.id, animalId),
            eq(schema.animalRescatado.version, animal.version),
            isNull(schema.animalRescatado.eliminado_en),
          ),
        )
        .returning();

      if (!updatedAnimal) {
        throw new ConcurrencyConflictError(
          'El animal fue modificado concurrentemente al emitir el alta médica.',
        );
      }

      const [historial] = await tx
        .insert(schema.historialEstadoAnimal)
        .values({
          animal_id: animalId,
          estado_anterior: animal.estado_actual,
          estado_nuevo: EstadoAnimal.ListoParaAdopcion,
          fecha_cambio: now,
          motivo_cambio: `Emisión de alta médica sanitaria ${altaMedica.codigo_certificado_sanitario} (RN-01).`,
          usuario_responsable_id: user.id,
        })
        .returning();

      return {
        alta_medica: altaMedica,
        animal: updatedAnimal,
        historial,
      };
    });
  }

  async revocarAltaMedica(
    rawAnimalId: string,
    rawBody: unknown,
    _user: AuthenticatedUser,
  ) {
    const animalId = requireUuid(rawAnimalId, 'id');
    const body = ensureObject(rawBody);
    const observaciones_finales = requireString(
      body,
      'observaciones_finales',
      4000,
    );

    const [animal] = await this.database.db
      .select({ id: schema.animalRescatado.id })
      .from(schema.animalRescatado)
      .where(
        and(
          eq(schema.animalRescatado.id, animalId),
          isNull(schema.animalRescatado.eliminado_en),
        ),
      )
      .limit(1);

    if (!animal) {
      throw new NotFoundException('Animal no encontrado.');
    }

    const [altaRevocada] = await this.database.db
      .update(schema.altaMedicaAdopcion)
      .set({
        vigente: false,
        observaciones_finales,
        actualizado_en: new Date(),
      })
      .where(eq(schema.altaMedicaAdopcion.animal_id, animalId))
      .returning();

    if (!altaRevocada) {
      throw new NotFoundException(
        'El animal no cuenta con un alta médica registrada.',
      );
    }

    return altaRevocada;
  }
}
