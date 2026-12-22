import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { DomainError } from '@sgrh/domain';

interface PgErrorShape {
  code?: unknown;
  constraint?: unknown;
  cause?: unknown;
}

function extractPgErrorInfo(err: unknown): {
  code?: string;
  constraint?: string;
} {
  let current: unknown = err;
  for (let i = 0; i < 5 && current && typeof current === 'object'; i += 1) {
    const rec = current as PgErrorShape;
    if (typeof rec.code === 'string' && rec.code.length > 0) {
      return {
        code: rec.code,
        constraint:
          typeof rec.constraint === 'string' ? rec.constraint : undefined,
      };
    }
    current = rec.cause;
  }
  return {};
}

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof DomainError) {
      response.status(exception.statusCode).json({
        statusCode: exception.statusCode,
        code: exception.code,
        message: exception.message,
        ...(hasDetails(exception) ? { details: exception.details } : {}),
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null) {
        response.status(status).json(body);
      } else {
        response.status(status).json({
          statusCode: status,
          message: String(body),
        });
      }
      return;
    }

    const pg = extractPgErrorInfo(exception);
    if (pg.code === '23505') {
      response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        message: pg.constraint
          ? `Conflicto de unicidad en la restricción ${pg.constraint}.`
          : 'El registro viola una restricción de unicidad.',
      });
      return;
    }

    if (pg.code === '23514') {
      response.status(HttpStatus.UNPROCESSABLE_ENTITY).json({
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'CHECK_CONSTRAINT_VIOLATION',
        message: pg.constraint
          ? `El dato viola la restricción de integridad ${pg.constraint}.`
          : 'Los datos enviados violan una restricción CHECK de integridad.',
      });
      return;
    }

    if (pg.code === '23503') {
      response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        code: 'FOREIGN_KEY_VIOLATION',
        message: 'La referencia relacionada no existe o no puede modificarse.',
      });
      return;
    }

    if (pg.code === '23001' || pg.code === '55000') {
      response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        code: 'IMMUTABILITY_VIOLATION',
        message:
          'Operación bloqueada por política de trazabilidad inmutable (RF-03 / RNF-04).',
      });
      return;
    }

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Error interno al procesar la solicitud.',
    });
  }
}

function hasDetails(
  error: DomainError,
): error is DomainError & { readonly details: readonly string[] } {
  return (
    'details' in error &&
    Array.isArray((error as { details?: unknown }).details) &&
    (error as { details: unknown[] }).details.length > 0
  );
}
