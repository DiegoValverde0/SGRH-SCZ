import { EstadoContratoAdopcion } from '../../enums';

export interface ContratoAdopcionFuentePublica {
  readonly numero_contrato: string;
  readonly codigo_unico_animal: string;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly fecha_entrega_animal: Date | string;
}

export interface ContratoVerificacionPublicaDTO {
  readonly numero_contrato: string;
  readonly codigo_unico_animal: string;
  readonly estado_contrato: EstadoContratoAdopcion;
  readonly fecha_entrega_animal: string;
  readonly verificado: true;
}

/**
 * Proyecta únicamente campos públicos no sensibles para verificación QR (RNF-02),
 * excluyendo explícitamente ci_documento, direccion_domicilio y telefono_contacto.
 */
export function proyectarContratoPublicoQr(
  contrato: ContratoAdopcionFuentePublica,
): ContratoVerificacionPublicaDTO {
  const fechaEntrega =
    contrato.fecha_entrega_animal instanceof Date
      ? contrato.fecha_entrega_animal.toISOString()
      : contrato.fecha_entrega_animal;

  return {
    numero_contrato: contrato.numero_contrato,
    codigo_unico_animal: contrato.codigo_unico_animal,
    estado_contrato: contrato.estado_contrato,
    fecha_entrega_animal: fechaEntrega,
    verificado: true,
  };
}
