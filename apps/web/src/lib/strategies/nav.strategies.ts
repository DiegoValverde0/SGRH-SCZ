import {
  RolUsuario,
  StrategyRegistry,
  type NamedStrategy,
} from '@sgrh/domain';

export type NavItemId =
  | 'panel'
  | 'animales'
  | 'hogares'
  | 'adopciones'
  | 'seguimiento'
  | 'admin';

export interface NavItemConfig {
  readonly id: NavItemId;
  readonly label: string;
  readonly href: string;
  readonly shortLabel: string;
}

export const ALL_NAV_ITEMS: Record<NavItemId, NavItemConfig> = {
  panel: { id: 'panel', label: '1. Panel General', shortLabel: 'Panel', href: '/' },
  animales: {
    id: 'animales',
    label: '2. Rescates y Animales',
    shortLabel: 'Animales',
    href: '/animales',
  },
  hogares: {
    id: 'hogares',
    label: '3. Hogares Temporales',
    shortLabel: 'Hogares',
    href: '/hogares',
  },
  adopciones: {
    id: 'adopciones',
    label: '4. Adopciones',
    shortLabel: 'Adopciones',
    href: '/adopciones',
  },
  seguimiento: {
    id: 'seguimiento',
    label: '5. Seguimiento',
    shortLabel: 'Seguimiento',
    href: '/seguimiento',
  },
  admin: {
    id: 'admin',
    label: '6. Catálogos y Usuarios',
    shortLabel: 'Admin',
    href: '/admin',
  },
};

export interface RoleNavigationStrategy extends NamedStrategy<RolUsuario> {
  readonly displayLabel: string;
  readonly badgeClass: string;
  readonly defaultRoute: string;
  readonly visibleNavIds: readonly NavItemId[];
  readonly canCreateRescate: boolean;
  readonly canManageHogares: boolean;
  readonly canOperateClinical: boolean;
  readonly canEvaluateAdoptions: boolean;
  readonly canGradeSeguimiento: boolean;
  readonly canManageAdmin: boolean;
  readonly canManageUsers: boolean;
  getNavItems(): NavItemConfig[];
}

class BaseRoleNavStrategy implements RoleNavigationStrategy {
  constructor(
    readonly key: RolUsuario,
    readonly displayLabel: string,
    readonly badgeClass: string,
    readonly defaultRoute: string,
    readonly visibleNavIds: readonly NavItemId[],
    private readonly caps: {
      canCreateRescate?: boolean;
      canManageHogares?: boolean;
      canOperateClinical?: boolean;
      canEvaluateAdoptions?: boolean;
      canGradeSeguimiento?: boolean;
      canManageAdmin?: boolean;
      canManageUsers?: boolean;
    },
  ) {}

  get canCreateRescate(): boolean {
    return Boolean(this.caps.canCreateRescate);
  }
  get canManageHogares(): boolean {
    return Boolean(this.caps.canManageHogares);
  }
  get canOperateClinical(): boolean {
    return Boolean(this.caps.canOperateClinical);
  }
  get canEvaluateAdoptions(): boolean {
    return Boolean(this.caps.canEvaluateAdoptions);
  }
  get canGradeSeguimiento(): boolean {
    return Boolean(this.caps.canGradeSeguimiento);
  }
  get canManageAdmin(): boolean {
    return Boolean(this.caps.canManageAdmin);
  }
  get canManageUsers(): boolean {
    return Boolean(this.caps.canManageUsers);
  }

  getNavItems(): NavItemConfig[] {
    return this.visibleNavIds.map((id) => ALL_NAV_ITEMS[id]);
  }
}

export class RoleNavigationContext extends StrategyRegistry<
  RolUsuario,
  RoleNavigationStrategy
> {
  forRole(rol: RolUsuario): RoleNavigationStrategy {
    return this.resolve(rol);
  }
}

export function createRoleNavigationContext(): RoleNavigationContext {
  return new RoleNavigationContext([
    new BaseRoleNavStrategy(
      RolUsuario.AdministradorRefugio,
      'Administrador',
      'bg-teal-50 text-teal-800 border-teal-200',
      '/',
      ['panel', 'animales', 'hogares', 'adopciones', 'seguimiento', 'admin'],
      {
        canCreateRescate: true,
        canManageHogares: true,
        canEvaluateAdoptions: true,
        canGradeSeguimiento: true,
        canManageAdmin: true,
        canManageUsers: true,
      },
    ),
    new BaseRoleNavStrategy(
      RolUsuario.CoordinadorRescatesHogares,
      'Coordinador',
      'bg-sky-50 text-sky-800 border-sky-200',
      '/',
      ['panel', 'animales', 'hogares', 'adopciones', 'seguimiento', 'admin'],
      {
        canCreateRescate: true,
        canManageHogares: true,
        canGradeSeguimiento: true,
        canManageAdmin: true,
      },
    ),
    new BaseRoleNavStrategy(
      RolUsuario.MedicoVeterinarioAliado,
      'Veterinario',
      'bg-emerald-50 text-emerald-800 border-emerald-200',
      '/animales',
      ['animales'],
      {
        canOperateClinical: true,
      },
    ),
    new BaseRoleNavStrategy(
      RolUsuario.EvaluadorAdopciones,
      'Evaluador',
      'bg-indigo-50 text-indigo-800 border-indigo-200',
      '/',
      ['panel', 'animales', 'adopciones', 'seguimiento'],
      {
        canEvaluateAdoptions: true,
        canGradeSeguimiento: true,
      },
    ),
    new BaseRoleNavStrategy(
      RolUsuario.VoluntarioHogarTemporal,
      'Voluntario',
      'bg-amber-50 text-amber-800 border-amber-200',
      '/hogares',
      ['animales', 'hogares'],
      {},
    ),
    new BaseRoleNavStrategy(
      RolUsuario.PostulanteAdoptante,
      'Postulante',
      'bg-slate-100 text-slate-800 border-slate-300',
      '/adopciones',
      ['animales', 'adopciones', 'seguimiento'],
      {},
    ),
  ]);
}

export const roleNavigationContext = createRoleNavigationContext();
