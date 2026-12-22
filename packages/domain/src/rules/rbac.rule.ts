import { RolUsuario } from '../enums';
import {
  AccionSistema,
  createDefaultRbacContext,
} from '../strategies/rbac/rbac.strategies';

export { AccionSistema };

const defaultRbacContext = createDefaultRbacContext();

export const MATRIZ_RBAC: Record<AccionSistema, readonly RolUsuario[]> =
  defaultRbacContext.toMatrix();

export function tienePermiso(rol: RolUsuario, accion: AccionSistema): boolean {
  return defaultRbacContext.isAllowed(rol, accion);
}

export function assertRoleAllowed(rol: RolUsuario, accion: AccionSistema): void {
  defaultRbacContext.assertAllowed(rol, accion);
}
