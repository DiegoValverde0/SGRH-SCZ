import type { RolUsuario } from '@sgrh/domain';

export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string;
  readonly nombre_completo: string;
  readonly rol: RolUsuario;
}
