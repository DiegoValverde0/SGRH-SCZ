# SGRH-SCZ — Interfaz Web (`@sgrh/web`)

Aplicación frontend operativa en **Next.js `16.4.3` (App Router + Turbopack)**, **React `19.2.4`** y **Tailwind CSS `4.3.3`**, integrada al monorepo `pnpm` con el paquete puro [`@sgrh/domain`](../../packages/domain/src/index.ts) (`transpilePackages: ['@sgrh/domain']`).

Consume la API REST de [`@sgrh/api`](../api/src/app.module.ts) mediante `NEXT_PUBLIC_API_URL` (por defecto `http://localhost:3001/api`).

---

## 1. Tokens Visuales y Diseño (`src/app/globals.css`)

| Token CSS / Uso | Valor | Aplicación |
| :--- | :--- | :--- |
| `--color-canvas` | `#F8FAFC` | Fondo general de la aplicación |
| `--color-surface` | `#FFFFFF` | Tarjetas `.card-surface`, modales y barra lateral |
| `--color-border-soft` | `#E2E8F0` | Bordes suaves de tarjetas, tablas/listas e inputs |
| `--color-brand` / `-hover` / `-soft` | `#0D9488` / `#0F766E` / `#CCFBF1` | Acciones primarias, estado activo y foco accesible |
| `--color-warn` | `#F59E0B` | Alertas medias, cuarentena y pendientes sanitarios |
| `--color-danger` | `#EF4444` | Bloqueos `RN-01`, errores críticos y revocatorias |
| Texto principal | `#0F172A` | Títulos y datos clave con alto contraste (`WCAG AA`) |
| `--font-sans` | `Inter, Segoe UI, system-ui, ...` | Tipografía limpia con soporte `prefers-reduced-motion` |

---

## 2. Mapa de Rutas (App Router — 9 Vistas + `_not-found`)

| Ruta | Archivo | Acceso | Propósito Principal |
| :--- | :--- | :--- | :--- |
| `/login` | [`src/app/login/page.tsx`](src/app/login/page.tsx) | Pública | Inicio de sesión JWT (`POST /api/auth/login`) y auto-registro público de `PostulanteAdoptante` (`>= 21` años, `POST /api/auth/register`). |
| `/verificar/[hashQr]` | [`src/app/verificar/[hashQr]/page.tsx`](src/app/verificar/[hashQr]/page.tsx) | Pública | Verificación ciudadana de contratos QR (`GET /api/contratos/verificar/:hashQr`) **sin PII** (`RNF-02`). |
| `/` | [`src/app/(dashboard)/page.tsx`](src/app/%28dashboard%29/page.tsx) | Protegida (redirige a `defaultRoute` según rol) | Panel general con 4 tarjetas KPI, distribución por estado FSM, animales recientes y modal `+ Nuevo Rescate`. |
| `/animales` | [`src/app/(dashboard)/animales/page.tsx`](src/app/%28dashboard%29/animales/page.tsx) | Protegida (6 roles) | Catálogo con filtros por especie (`Todos`, `Perro`, `Gato`), estado FSM, buscador `SCZ-*`/nombre (`?q=`) y modal `+ Nuevo Rescate`. |
| `/animales/[id]` | [`src/app/(dashboard)/animales/[id]/page.tsx`](src/app/%28dashboard%29/animales/[id]/page.tsx) | Protegida (6 roles; mutaciones por RBAC) | Expediente integral: stepper 6 estados, ficha biométrica (`RF-02`), evaluación conductual, checklist sanitario, registro de vacunas/esterilización, **candado visual `RN-01`** para alta/revocación médica, transición FSM optimista e historial `append-only`. |
| `/hogares` | [`src/app/(dashboard)/hogares/page.tsx`](src/app/%28dashboard%29/hogares/page.tsx) | Protegida (`Admin`, `Coord`, `Voluntario`; guarda RBAC cliente) | Red de hogares con filtros de 1 clic y selector de estrategia de ranking, creación/edición de capacidad (`version`), asignación concurrente, bitácora diaria (`CP-10`, enlaces validados con `isSafeHttpUrl` + `rel="noopener noreferrer"`) y solicitudes/reasignación atómica de relevos. |
| `/adopciones` | [`src/app/(dashboard)/adopciones/page.tsx`](src/app/%28dashboard%29/adopciones/page.tsx) | Protegida (`Admin`, `Coord`, `Evaluador`, `Postulante`; guarda RBAC cliente) | Panel dual de solicitudes (`ScoreGauge`, cuestionario `RN-03`, perfil Strategy `Estandar`/`AltaEnergia`, visita domiciliaria `RF-11`, aprobación exclusiva `RN-04`, retiro) y pestaña de contratos con aviso PII bajo `clausulas_especiales`, vista previa QR (`qrcode`), enlace codificado (`encodeURIComponent` + `rel="noopener noreferrer"`) y descarga PDF `1.4`. |
| `/seguimiento` | [`src/app/(dashboard)/seguimiento/page.tsx`](src/app/%28dashboard%29/seguimiento/page.tsx) | Protegida (`Admin`, `Coord`, `Evaluador`, `Postulante`; guarda RBAC cliente) | Línea de tiempo de hitos (`Día 30`, `90`, `180`), calificación de visitas (evidencia validada con `isSafeHttpUrl`), verificación de atrasos/esterilizaciones vencidas, denuncias externas, resolución de alertas (`RN-05`) y consulta persistente (`GET /api/seguimiento/revocatorias`) + apertura/ejecución de expedientes de revocatoria (`RF-15`). |
| `/admin` | [`src/app/(dashboard)/admin/page.tsx`](src/app/%28dashboard%29/admin/page.tsx) | Protegida (lectura catálogos; mutación `Admin`/`Coord`; usuarios solo `Admin`) | Administración de clínicas veterinarias aliadas, protocolos sanitarios por especie y cuentas RBAC (creación y activación/desactivación con bloqueo de autodesactivación). |

---

## 3. Estructura de `src/` y Patrón Strategy en UI

```text
apps/web/src/
├── app/
│   ├── globals.css                      # Tailwind v4 + @theme inline + cursor: pointer + .card-surface
│   ├── icon.svg                         # Favicon SVG de marca (#0D9488) — evita 404 /favicon.ico
│   ├── layout.tsx                       # RootLayout (lang="es") + AuthProvider
│   ├── login/page.tsx                   # Login y auto-registro público (id/name/htmlFor/autoComplete)
│   ├── verificar/[hashQr]/page.tsx      # Verificación QR pública sin PII
│   └── (dashboard)/
│       ├── layout.tsx                   # Guardia cliente + AppShell
│       ├── page.tsx                     # Panel general KPIs (+ NuevoRescateModal)
│       ├── animales/page.tsx            # Catálogo de animales (+ NuevoRescateModal)
│       ├── animales/[id]/page.tsx       # Expediente + candado RN-01 + FSM
│       ├── hogares/page.tsx             # Red de hogares, bitácora y relevos
│       ├── adopciones/page.tsx          # Solicitudes, scoring y contratos QR
│       ├── seguimiento/page.tsx         # Hitos, alertas y revocatorias persistidas
│       └── admin/page.tsx               # Catálogos y usuarios RBAC
├── components/
│   ├── AppShell.tsx                     # Sidebar fija (lg), drawer móvil, buscador global y modal ayuda
│   ├── NuevoRescateModal.tsx            # Modal compartido para registro rápido de rescates (page + animales)
│   ├── QrCodePreview.tsx                # Generación local de imagen QR (qrcode.toDataURL)
│   └── UiPrimitives.tsx                 # StatusBadge, KpiCard, FeedbackBanner, LoadingState, EmptyState, Modal (Escape/scroll lock/foco), ScoreGauge
├── lib/
│   ├── api.ts                           # Cliente HTTP tipado (API_BASE_URL, apiFetch, isSafeHttpUrl, ApiClientError, downloadContratoPdf)
│   ├── auth-context.tsx                 # AuthProvider / useAuth (sesión /auth/me)
│   └── strategies/
│       ├── nav.strategies.ts            # RoleNavigationContext (6 roles, navegación y capacidades UI)
│       └── badge.strategies.ts          # statusBadgeRegistry (45 estados/severidades vía StrategyRegistry)
└── types/
    └── qrcode.d.ts                      # Declaración de tipos para qrcode.toDataURL
```

Ambos registros Strategy reutilizan `StrategyRegistry` de `@sgrh/domain` y se documentan en detalle en [`docs/06-PATRON-STRATEGY.md`](../../docs/06-PATRON-STRATEGY.md#5-estrategias-ui-en-appsweb-reutilizando-strategyregistry).

---

## 4. Ejecución Local y Compilación

Desde la raíz del monorepo:

```powershell
# Desarrollo (http://localhost:3000) — requiere API activa en puerto 3001
pnpm web:dev

# Verificación de tipos en todo el monorepo
pnpm typecheck

# Build de producción (Turbopack)
pnpm web:build
```

Variables opcionales en `apps/web/.env.local` (no versionar secretos):

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

> **Notas técnicas y de seguridad verificadas:**
> - **Headers HTTP de seguridad (`next.config.ts`, `H-WEB-03` cerrado):** `poweredByHeader: false` y 5 cabeceras en `/:path*`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` y `Content-Security-Policy` (`default-src 'self'`, `connect-src` dinámico desde `NEXT_PUBLIC_API_URL`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`). *Nota:* `script-src` mantiene `'unsafe-inline' 'unsafe-eval'` y `img-src` admite `https: http:` para evidencias externas; endurecer con nonces antes de despliegue productivo.
> - **Offline / `pnpm-lock.yaml`:** El lockfile incluye `@tailwindcss/oxide-win32-x64-msvc@4.3.3` y `@next/swc-win32-x64-msvc@16.4.3` como `optionalDependencies` verificadas (`integrity` SHA-512), permitiendo `pnpm install --offline --frozen-lockfile`.
> - **Seguridad / Dependencias (`H-WEB-01` abierto):** `next build` reporta un aviso de seguridad para Next.js `16.4.3` sugiriendo `next upgrade --agent=security`, pendiente de decisión del usuario cuando exista conectividad TLS confiable.
> - **Sesión y validación cliente (`H-WEB-02` abierto):** El JWT se guarda en `localStorage` (`sgrh_scz_token`). Mitigado parcialmente por `0` usos de `dangerouslySetInnerHTML`/`innerHTML`/`eval`, `isSafeHttpUrl` y CSP; la migración a cookie `HttpOnly` queda como mejora de hardening productivo. Véanse hallazgos completos en [`docs/05-CASOS-PRUEBA-Y-DEFECTOS.md`](../../docs/05-CASOS-PRUEBA-Y-DEFECTOS.md).
> - **Backend fail-closed:** Las capacidades y guardas de redirección de `RoleNavigationContext` solo adaptan la experiencia visual; toda autorización real se exige en el servidor (`AuthGuard` + `RolesGuard` + `RBAC_CONTEXT`).
