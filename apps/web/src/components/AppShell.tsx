'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  FileCheck2,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PawPrint,
  Search,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import {
  roleNavigationContext,
  type NavItemId,
} from '@/lib/strategies/nav.strategies';
import { Modal } from './UiPrimitives';

const NAV_ICONS: Record<NavItemId, ReactNode> = {
  panel: <LayoutDashboard className="h-4 w-4 shrink-0" />,
  animales: <PawPrint className="h-4 w-4 shrink-0" />,
  hogares: <Home className="h-4 w-4 shrink-0" />,
  adopciones: <FileCheck2 className="h-4 w-4 shrink-0" />,
  seguimiento: <Activity className="h-4 w-4 shrink-0" />,
  admin: <Settings className="h-4 w-4 shrink-0" />,
};

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');

  if (!user) return null;

  const strategy = roleNavigationContext.forRole(user.rol);
  const navItems = strategy.getNavItems();

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalQuery.trim();
    if (!q) return;
    router.push(`/animales?q=${encodeURIComponent(q)}`);
    setMobileOpen(false);
  };

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E2E8F0]">
      <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-sm">
          <PawPrint className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-tight text-slate-900">
            SGRH-SCZ
          </p>
          <p className="truncate text-[11px] text-slate-500">
            Refugios y Adopciones
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3" aria-label="Navegación principal">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-teal-50 text-[#0D9488]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {NAV_ICONS[item.id]}
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[#E2E8F0] p-3">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0" />
            <span className="font-medium truncate">RBAC Strategy Activo</span>
          </div>
          <p className="mt-1 truncate text-xs font-semibold text-slate-900">
            {user.nombre_completo}
          </p>
          <p className="truncate text-[11px] text-slate-500">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-[#EF4444] transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC]">
      {/* Sidebar escritorio */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {SidebarContent}
      </aside>

      {/* Drawer móvil */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-64 max-w-[82vw]">
            {SidebarContent}
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Cerrar menú"
              className="absolute right-2 top-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Área principal */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú"
              className="rounded-lg border border-[#E2E8F0] p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <form onSubmit={handleSearch} className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Buscar por código SCZ o nombre..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${strategy.badgeClass}`}
            >
              {strategy.displayLabel}
            </span>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Ayuda rápida"
              className="rounded-xl border border-[#E2E8F0] p-2 text-slate-500 hover:bg-slate-50 hover:text-[#0D9488]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      <Modal
        open={helpOpen}
        title="Ayuda Rápida — Reglas de Negocio (SGRH-SCZ)"
        subtitle="Candados lógicos activos mediante el patrón Strategy"
        onClose={() => setHelpOpen(false)}
      >
        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <div className="rounded-xl bg-teal-50/60 border border-teal-100 p-3">
            <p className="font-semibold text-teal-900">RN-01 · Candado Sanitario</p>
            <p className="mt-0.5">Solo un <strong>MedicoVeterinarioAliado</strong> puede emitir el alta médica y únicamente si vacunas obligatorias y esterilización/exención están registradas.</p>
          </div>
          <div className="rounded-xl bg-sky-50/60 border border-sky-100 p-3">
            <p className="font-semibold text-sky-900">RN-02 · Capacidad y Concurrencia</p>
            <p className="mt-0.5">Cada asignación usa bloqueo optimista (<code>version</code>) y restricción CHECK en PostgreSQL para impedir sobreocupación de hogares.</p>
          </div>
          <div className="rounded-xl bg-amber-50/60 border border-amber-100 p-3">
            <p className="font-semibold text-amber-900">RN-03 / RN-04 · Scoring y Exclusividad</p>
            <p className="mt-0.5">Falta de cerramiento o incompatibilidad con niños rechazan automáticamente. Aprobar una solicitud cancela las demás activas en la misma transacción.</p>
          </div>
          <div className="rounded-xl bg-red-50/60 border border-red-100 p-3">
            <p className="font-semibold text-red-900">RN-05 / RNF-02 · Seguimiento y QR Público</p>
            <p className="mt-0.5">Atrasos mayores a 7 días o calificaciones deficientes disparan alertas críticas. La verificación QR pública oculta cédula, dirección y teléfono.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
