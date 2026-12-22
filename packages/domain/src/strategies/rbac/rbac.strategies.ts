import { RolUsuario } from '../../enums';
import { ForbiddenRoleError } from '../../errors';
import { NamedStrategy, StrategyRegistry } from '../strategy';

export const AccionSistema = {
  CREAR_RESCATE: 'CREAR_RESCATE',
  ASIGNAR_HOGAR_TEMPORAL: 'ASIGNAR_HOGAR_TEMPORAL',
  REGISTRAR_BITACORA_HOGAR: 'REGISTRAR_BITACORA_HOGAR',
  SOLICITAR_RELEVO_HOGAR: 'SOLICITAR_RELEVO_HOGAR',
  REGISTRAR_VACUNA: 'REGISTRAR_VACUNA',
  REGISTRAR_ESTERILIZACION: 'REGISTRAR_ESTERILIZACION',
  EMITIR_ALTA_MEDICA: 'EMITIR_ALTA_MEDICA',
  REVOCAR_ALTA_MEDICA: 'REVOCAR_ALTA_MEDICA',
  EVALUAR_SOLICITUD: 'EVALUAR_SOLICITUD',
  REGISTRAR_VISITA_DOMICILIARIA: 'REGISTRAR_VISITA_DOMICILIARIA',
  APROBAR_SOLICITUD: 'APROBAR_SOLICITUD',
  GENERAR_CONTRATO: 'GENERAR_CONTRATO',
  REGISTRAR_SEGUIMIENTO: 'REGISTRAR_SEGUIMIENTO',
  ABRIR_REVOCATORIA: 'ABRIR_REVOCATORIA',
  VER_DATOS_PERSONALES: 'VER_DATOS_PERSONALES',
  CREAR_SOLICITUD_ADOPCION: 'CREAR_SOLICITUD_ADOPCION',
  ENVIAR_CUESTIONARIO_PROPIO: 'ENVIAR_CUESTIONARIO_PROPIO',
  CARGAR_EVIDENCIA_SEGUIMIENTO: 'CARGAR_EVIDENCIA_SEGUIMIENTO',
  GESTIONAR_USUARIOS: 'GESTIONAR_USUARIOS',
  GESTIONAR_CATALOGOS: 'GESTIONAR_CATALOGOS',
  VER_CATALOGO_ANIMALES: 'VER_CATALOGO_ANIMALES',
  LISTAR_SOLICITUDES_ADOPCION: 'LISTAR_SOLICITUDES_ADOPCION',
  RETIRAR_SOLICITUD_PROPIA: 'RETIRAR_SOLICITUD_PROPIA',
} as const;
export type AccionSistema = (typeof AccionSistema)[keyof typeof AccionSistema];

export interface AuthorizationPolicyStrategy extends NamedStrategy<AccionSistema> {
  readonly allowedRoles: readonly RolUsuario[];
  isAllowed(rol: RolUsuario): boolean;
  assertAllowed(rol: RolUsuario): void;
}

export class RoleListPolicyStrategy implements AuthorizationPolicyStrategy {
  readonly key: AccionSistema;
  readonly allowedRoles: readonly RolUsuario[];

  constructor(key: AccionSistema, allowedRoles: readonly RolUsuario[]) {
    this.key = key;
    this.allowedRoles = Object.freeze([...allowedRoles]);
  }

  isAllowed(rol: RolUsuario): boolean {
    return this.allowedRoles.includes(rol);
  }

  assertAllowed(rol: RolUsuario): void {
    if (!this.isAllowed(rol)) {
      throw new ForbiddenRoleError(
        `El rol ${rol} no está autorizado para ejecutar la acción ${this.key}.`,
      );
    }
  }
}

export class SoloVeterinarioPolicyStrategy extends RoleListPolicyStrategy {
  constructor(key: AccionSistema) {
    super(key, [RolUsuario.MedicoVeterinarioAliado]);
  }
}

export class OperativoRefugioPolicyStrategy extends RoleListPolicyStrategy {
  constructor(key: AccionSistema) {
    super(key, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.CoordinadorRescatesHogares,
    ]);
  }
}

export class CuidadoHogarPolicyStrategy extends RoleListPolicyStrategy {
  constructor(key: AccionSistema) {
    super(key, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.CoordinadorRescatesHogares,
      RolUsuario.VoluntarioHogarTemporal,
    ]);
  }
}

export class EvaluacionAdopcionPolicyStrategy extends RoleListPolicyStrategy {
  constructor(key: AccionSistema) {
    super(key, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.EvaluadorAdopciones,
    ]);
  }
}

export class SeguimientoPolicyStrategy extends RoleListPolicyStrategy {
  constructor(key: AccionSistema) {
    super(key, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.EvaluadorAdopciones,
      RolUsuario.CoordinadorRescatesHogares,
    ]);
  }
}

export class DatosPersonalesPolicyStrategy extends RoleListPolicyStrategy {
  constructor(key: AccionSistema = AccionSistema.VER_DATOS_PERSONALES) {
    super(key, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.CoordinadorRescatesHogares,
      RolUsuario.EvaluadorAdopciones,
    ]);
  }
}

export class AutoservicioPostulantePolicyStrategy extends RoleListPolicyStrategy {
  constructor(key: AccionSistema) {
    super(key, [RolUsuario.PostulanteAdoptante]);
  }
}

export class RbacAuthorizationContext extends StrategyRegistry<
  AccionSistema,
  AuthorizationPolicyStrategy
> {
  isAllowed(rol: RolUsuario, accion: AccionSistema): boolean {
    return this.resolve(accion).isAllowed(rol);
  }

  assertAllowed(rol: RolUsuario, accion: AccionSistema): void {
    this.resolve(accion).assertAllowed(rol);
  }

  toMatrix(): Record<AccionSistema, readonly RolUsuario[]> {
    const matrix = {} as Record<AccionSistema, readonly RolUsuario[]>;
    for (const accion of Object.values(AccionSistema) as AccionSistema[]) {
      matrix[accion] = this.resolve(accion).allowedRoles;
    }
    return matrix;
  }
}

export function createDefaultRbacContext(): RbacAuthorizationContext {
  return new RbacAuthorizationContext([
    new OperativoRefugioPolicyStrategy(AccionSistema.CREAR_RESCATE),
    new OperativoRefugioPolicyStrategy(AccionSistema.ASIGNAR_HOGAR_TEMPORAL),
    new CuidadoHogarPolicyStrategy(AccionSistema.REGISTRAR_BITACORA_HOGAR),
    new CuidadoHogarPolicyStrategy(AccionSistema.SOLICITAR_RELEVO_HOGAR),
    new SoloVeterinarioPolicyStrategy(AccionSistema.REGISTRAR_VACUNA),
    new SoloVeterinarioPolicyStrategy(AccionSistema.REGISTRAR_ESTERILIZACION),
    new SoloVeterinarioPolicyStrategy(AccionSistema.EMITIR_ALTA_MEDICA),
    new SoloVeterinarioPolicyStrategy(AccionSistema.REVOCAR_ALTA_MEDICA),
    new EvaluacionAdopcionPolicyStrategy(AccionSistema.EVALUAR_SOLICITUD),
    new EvaluacionAdopcionPolicyStrategy(
      AccionSistema.REGISTRAR_VISITA_DOMICILIARIA,
    ),
    new EvaluacionAdopcionPolicyStrategy(AccionSistema.APROBAR_SOLICITUD),
    new EvaluacionAdopcionPolicyStrategy(AccionSistema.GENERAR_CONTRATO),
    new SeguimientoPolicyStrategy(AccionSistema.REGISTRAR_SEGUIMIENTO),
    new OperativoRefugioPolicyStrategy(AccionSistema.ABRIR_REVOCATORIA),
    new DatosPersonalesPolicyStrategy(AccionSistema.VER_DATOS_PERSONALES),
    new AutoservicioPostulantePolicyStrategy(
      AccionSistema.CREAR_SOLICITUD_ADOPCION,
    ),
    new AutoservicioPostulantePolicyStrategy(
      AccionSistema.ENVIAR_CUESTIONARIO_PROPIO,
    ),
    new AutoservicioPostulantePolicyStrategy(
      AccionSistema.CARGAR_EVIDENCIA_SEGUIMIENTO,
    ),
    new RoleListPolicyStrategy(AccionSistema.GESTIONAR_USUARIOS, [
      RolUsuario.AdministradorRefugio,
    ]),
    new OperativoRefugioPolicyStrategy(AccionSistema.GESTIONAR_CATALOGOS),
    new RoleListPolicyStrategy(AccionSistema.VER_CATALOGO_ANIMALES, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.CoordinadorRescatesHogares,
      RolUsuario.MedicoVeterinarioAliado,
      RolUsuario.EvaluadorAdopciones,
      RolUsuario.VoluntarioHogarTemporal,
      RolUsuario.PostulanteAdoptante,
    ]),
    new RoleListPolicyStrategy(AccionSistema.LISTAR_SOLICITUDES_ADOPCION, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.CoordinadorRescatesHogares,
      RolUsuario.EvaluadorAdopciones,
      RolUsuario.PostulanteAdoptante,
    ]),
    new RoleListPolicyStrategy(AccionSistema.RETIRAR_SOLICITUD_PROPIA, [
      RolUsuario.AdministradorRefugio,
      RolUsuario.EvaluadorAdopciones,
      RolUsuario.PostulanteAdoptante,
    ]),
  ]);
}
