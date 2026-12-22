export class DomainError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(message: string, code: string, statusCode: number) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class DomainValidationError extends DomainError {
  readonly details: readonly string[];

  constructor(message: string, details: readonly string[] = []) {
    super(message, 'DOMAIN_VALIDATION_ERROR', 422);
    this.details = details;
  }
}

export class ConcurrencyConflictError extends DomainError {
  constructor(message = 'Conflicto de concurrencia optimista al actualizar el registro.') {
    super(message, 'CONCURRENCY_CONFLICT', 409);
  }
}

export class ForbiddenRoleError extends DomainError {
  constructor(message = 'El rol del usuario no tiene permiso para ejecutar esta operación.') {
    super(message, 'FORBIDDEN_ROLE', 403);
  }
}

export class InvalidStateTransitionError extends DomainError {
  readonly currentState: string;
  readonly targetState: string;

  constructor(currentState: string, targetState: string, message?: string) {
    super(
      message ?? `Transición de estado inválida: ${currentState} -> ${targetState}.`,
      'INVALID_STATE_TRANSITION',
      409,
    );
    this.currentState = currentState;
    this.targetState = targetState;
  }
}
