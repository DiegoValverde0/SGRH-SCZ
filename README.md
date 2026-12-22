# SGRH-SCZ — Sistema Integral de Gestión de Refugios de Animales, Hogares Temporales y Adopciones con Seguimiento

**Ubicación:** Santa Cruz de la Sierra, Bolivia  
**Autor:** Diego Alexander Valverde Ribera — Programación IV (UPDS)

`SGRH-SCZ` centraliza el ciclo de vida de animales rescatados desde su denuncia en vía pública hasta el cierre del seguimiento post-adopción a los 180 días, aplicando candados de dominio, concurrencia optimista y trazabilidad inmutable (`append-only`).

---

## Stack Tecnológico

| Capa / Ámbito | Tecnología Implementada (Fullstack + Strategy) |
| :--- | :--- |
| **Monorepo y paquetes** | `pnpm@10.33.0` (`packages/*`, `apps/api`, `apps/web`) |
| **Núcleo de Dominio (`@sgrh/domain`)** | TypeScript `5.9.3` (cero dependencias de framework; **10 familias Strategy** backend/dominio con `StrategyRegistry`) |
| **Backend API (`@sgrh/api`)** | NestJS `11.1.18`, JWT `HS256` + `RBAC` global *fail-closed*, `bcrypt 6.0.0`, `dotenv 16.6.1` |
| **Frontend Web (`@sgrh/web`)** | Next.js `16.4.3` (App Router + Turbopack), React `19.2.4`, Tailwind CSS `4.3.3`, `lucide-react 1.8.0`, `qrcode 1.5.4` (**2 registros Strategy UI** reutilizando `StrategyRegistry`) |
| **ORM y Migraciones** | Drizzle ORM `0.45.4`, `drizzle-kit 0.31.11`, `pg 8.23.1` |
| **Base de Datos** | PostgreSQL `15` (`postgres:15-alpine` en Docker, puerto `5434`, bases `sgrh_scz` y `sgrh_scz_test`) |
| **Pruebas Automatizadas** | Jest `30.3.0`, `ts-jest 29.4.9` (**`9/9` suites, `44/44` tests, `0` todo**, `20,288 s` en backend/BD); `pnpm web:build` (`10/10` páginas estáticas) y QA Chrome en vivo sobre rutas públicas (`/login` y `/verificar/[hashQr]` con contrato vigente) |

---

## Arquitectura en 4 Capas y Estructura del Repositorio

El sistema aplica la regla de dependencia **`Presentación -> Aplicación -> Dominio <- Persistencia`**, manteniendo la capa de dominio aislada de NestJS, Next.js, Drizzle y `pg`:

1. **Presentación (`apps/web/src/`, `apps/api/src/modules/*/*.controller.ts`, `apps/api/src/health/`):** Interfaz web Next.js `16.4.3` + Tailwind CSS `4.3.3` (**9 vistas App Router** con `RoleNavigationContext` y `statusBadgeRegistry`) y controladores REST `/api` con `DomainExceptionFilter` y guards globales `AuthGuard` + `RolesGuard` (*fail-closed*).
2. **Aplicación (`apps/api/src/modules/*/*.service.ts`):** Orquestación transaccional ACID, bloqueo optimista (`version`), enmascaramiento PII (`RNF-02`), *ownership checks* e inyección de las 10 familias Strategy mediante `StrategiesModule` (`@Global()`).
3. **Dominio (`packages/domain/src/`):** Enumeraciones, errores tipados, catálogo de 19 zonas de Santa Cruz, máquinas de estado finitas (`FSM`), reglas invariantes (`RN-01`..`RN-05`, `RBAC`) y núcleo genérico **Strategy** (`StrategyRegistry` en `src/strategies/strategy.ts`).
4. **Persistencia (`apps/api/src/db/`, `apps/api/src/database/`, `apps/api/drizzle/`):** Esquema relacional de 25 tablas (`usuario` + 24 entidades de negocio), migraciones SQL versionadas, restricciones `CHECK`, índices únicos parciales y triggers PL/pgSQL.

### Patrón Strategy y Endpoints Principales de la API (`/api`)

Las 10 familias de estrategias de dominio/backend (RBAC, prioridad de rescate, guardas FSM, elegibilidad y ranking de hogares, esterilización, protocolo por especie, perfiles de scoring de adopción, alertas de bienestar y calendarios de hitos) junto con los **2 registros Strategy de la UI** (`RoleNavigationContext` y `statusBadgeRegistry`) se detallan en [`docs/06-PATRON-STRATEGY.md`](docs/06-PATRON-STRATEGY.md) y en [`docs/03-ARQUITECTURA-Y-BD.md`](docs/03-ARQUITECTURA-Y-BD.md#6-refactorización-con-patrón-de-diseño-strategy-fases-24).

- **Públicos (`@Public()`, `4` rutas):** `GET /api/health` · `POST /api/auth/login` · `POST /api/auth/register` (solo `PostulanteAdoptante`, `>= 21` años) · `GET /api/contratos/verificar/:hashQr` (sin PII, `RNF-02`)
- **Auth, Usuarios y Dashboard:** `GET /api/auth/me` · `GET/POST /api/usuarios` · `PATCH /api/usuarios/:id/estado` · `GET /api/dashboard/kpis`
- **Catálogos (`CatalogosModule`):** `GET/POST/PATCH /api/veterinarias` · `GET/POST/PATCH /api/protocolos-sanitarios`
- **Rescates y Animales:** `POST/GET /api/rescates` · `PATCH /api/rescates/:id/estado` · `GET /api/animales` · `GET /api/animales/:id` · `PUT /api/animales/:id/ficha` · `POST /api/animales/:id/evaluacion-conductual` · `POST /api/animales/:id/transicion`
- **Hogares Temporales y Relevos:** `GET/POST /api/hogares` · `PATCH /api/hogares/:id/capacidad` · `GET /api/hogares/elegibles/:animalId` · `GET/POST /api/asignaciones-hogar` · `GET/POST /api/asignaciones-hogar/:id/bitacora` · `POST /api/asignaciones-hogar/:id/{finalizar,relevo}` · `GET /api/relevos` · `POST /api/relevos/:id/reasignar`
- **Sanitario:** `GET /api/animales/:id/protocolo-sanitario` · `POST /api/animales/:id/{vacunas,esterilizacion,alta-medica}` · `POST /api/animales/:id/alta-medica/revocar`
- **Adopciones y Contratos:** `POST/GET /api/solicitudes-adopcion` · `POST /api/solicitudes-adopcion/:id/{retirar,cuestionario,visita-domiciliaria,aprobar,contrato}` · `GET /api/contratos` · `GET /api/contratos/:id/pdf` (PDF `1.4` real con hash SHA-256 + URL QR pública, sin PII)
- **Seguimiento y Alertas:** `GET /api/seguimiento/contratos/:contratoId` · `POST /api/seguimiento/hitos/:hitoId/reporte` · `POST /api/seguimiento/hitos/verificar-atrasos` · `GET/POST /api/seguimiento/alertas` · `PATCH /api/seguimiento/alertas/:id/resolver` · `POST /api/seguimiento/verificar-esterilizaciones` · `GET/POST /api/seguimiento/revocatorias` · `POST /api/seguimiento/revocatorias/:id/ejecutar`

#### Rutas Principales de la Interfaz Web (`apps/web`, puerto `3000`)

- **Públicas:** `/login` (inicio de sesión y auto-registro `PostulanteAdoptante`) · `/verificar/[hashQr]` (verificación QR sin PII, `RNF-02`)
- **Operativas (protegidas con `AuthProvider` + `RoleNavigationContext`):** `/` (KPIs y rescate rápido) · `/animales` (catálogo) · `/animales/[id]` (expediente, candado `RN-01` y FSM) · `/hogares` (red de hogares, bitácora y relevos) · `/adopciones` (solicitudes, scoring, contratos QR y PDF) · `/seguimiento` (hitos 30/90/180, alertas y revocatorias) · `/admin` (veterinarias, protocolos y usuarios RBAC)

Documentación de frontend: [`apps/web/README.md`](apps/web/README.md).

#### Índice de Documentación (`docs/`)
- [01-PRD.md](docs/01-PRD.md) — Requerimientos de producto, roles RBAC, flujos y reglas `RN-01`..`RN-05`
- [02-SRS.md](docs/02-SRS.md) — Requerimientos funcionales/no funcionales y máquinas de estado finitas (`FSM`)
- [03-ARQUITECTURA-Y-BD.md](docs/03-ARQUITECTURA-Y-BD.md) — Arquitectura en 4 capas, 25 tablas en 3FN, triggers y migraciones
- [04-PLAN-CALIDAD-ISO25010.md](docs/04-PLAN-CALIDAD-ISO25010.md) — Plan QA/QC ISO/IEC 25010, controles por etapa SDLC, Ética y ODS 9
- [05-CASOS-PRUEBA-Y-DEFECTOS.md](docs/05-CASOS-PRUEBA-Y-DEFECTOS.md) — Matriz `CP-01`..`CP-10`, evidencia Jest/Chrome y defectos `DEF-01`..`DEF-09` + `H-WEB-01`..`H-WEB-16`
- [06-PATRON-STRATEGY.md](docs/06-PATRON-STRATEGY.md) — Guía completa del patrón **Strategy** (diagramas Mermaid, 10 familias backend + 2 registros UI con `45` badges y ejemplo OCP)
- [07-MODULOS-Y-API.md](docs/07-MODULOS-Y-API.md) — Catálogo detallado de módulos NestJS, endpoints, payloads, validaciones y mapeo a vistas de `apps/web`
- [08-CASOS-DE-USO-E-HISTORIAS-USUARIO.md](docs/08-CASOS-DE-USO-E-HISTORIAS-USUARIO.md) — Casos de uso, historias de usuario (`HU-01`..`HU-21`) y trazabilidad hasta rutas UI

```text
SGRH-SCZ/
├── apps/
│   ├── api/
│   │   ├── drizzle/
│   │   │   ├── 0000_init_sgrh_scz.sql
│   │   │   ├── 0001_constraints_and_triggers.sql
│   │   │   ├── meta/
│   │   │   └── sql/constraints-and-triggers.sql
│   │   ├── src/
│   │   │   ├── common/          # Decoradores, DomainExceptionFilter, validation.helpers, pii-mask/code-generator/contract-pdf
│   │   │   ├── database/        # DatabaseModule y DatabaseService (Pool pg + Drizzle)
│   │   │   ├── db/              # schema.ts, index.ts, migrate.ts, seed.ts
│   │   │   ├── health/          # GET /api/health (@Public)
│   │   │   ├── modules/         # auth, usuarios, catalogos, rescates, hogares, sanitario, adopciones, seguimiento, dashboard, strategies
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   └── drizzle.config.ts
│   └── web/
│       ├── src/
│       │   ├── app/             # App Router: icon.svg, /login, /verificar/[hashQr] y (dashboard)/* (9 vistas)
│       │   ├── components/      # AppShell.tsx, NuevoRescateModal.tsx, QrCodePreview.tsx, UiPrimitives.tsx
│       │   ├── lib/             # api.ts, auth-context.tsx, strategies/{nav,badge}.strategies.ts
│       │   └── types/           # qrcode.d.ts
│       ├── next.config.ts       # Headers HTTP seguridad/CSP + poweredByHeader: false
│       ├── postcss.config.mjs
│       ├── package.json
│       ├── tsconfig.json
│       └── README.md            # Guía del frontend Next.js 16 + Tailwind CSS v4
├── docker/
│   └── postgres/
│       └── init-databases.sql   # Crea sgrh_scz_test y habilita pgcrypto
├── docs/                        # 01-PRD .. 08-CASOS-DE-USO-E-HISTORIAS-USUARIO (ver índice abajo)
├── packages/
│   └── domain/
│       ├── src/
│       │   ├── catalogs/zonas-scz.ts
│       │   ├── fsm/             # animal.fsm.ts, solicitud-adopcion.fsm.ts, soporte.fsm.ts
│       │   ├── rules/           # alta-medica.rule.ts, compatibilidad-adopcion.rule.ts, rbac.rule.ts
│       │   ├── strategies/      # strategy.ts + 6 dominios (rbac, rescate, hogares, sanitario, adopcion, seguimiento)
│       │   ├── enums.ts
│       │   ├── errors.ts
│       │   └── index.ts
│       └── tsconfig.build.json  # Compila @sgrh/domain a dist/ (DEF-08)
├── tests/
│   ├── api/extended-api-e2e.spec.ts
│   ├── api/strategy-api-e2e.spec.ts
│   ├── db/schema-integrity.spec.ts
│   ├── helpers/db-test-client.ts
│   ├── strategy-pattern.spec.ts
│   └── cp-01..cp-05-*.spec.ts
├── .env.example
├── docker-compose.yml
├── jest.config.cjs
├── package.json
└── pnpm-workspace.yaml
```

---

## Requisitos Previos

- **Node.js** (compatible con `@types/node` 24 / LTS vigente)
- **pnpm** `10.33.0`
- **Docker** y **Docker Compose** (para levantar PostgreSQL 15 en el puerto `5434`)
- Archivo `.env` en la raíz del proyecto copiado desde `.env.example`

---

## Puesta en Marcha Local (Guía Rápida para Evaluación)

> **Nota para evaluación:** Con **Docker Desktop iniciado** y `pnpm@10.33.0` (`corepack enable` si no lo tienes instalado), los pasos siguientes levantan el sistema completo desde un clon limpio en menos de 3 minutos.

### 1. Clonar, configurar `.env` e instalar dependencias

**Windows (PowerShell):**
```powershell
git clone https://github.com/DiegoValverde0/SGRH-SCZ.git
cd SGRH-SCZ
Copy-Item .env.example .env
pnpm install
```

**macOS / Linux (Bash):**
```bash
git clone https://github.com/DiegoValverde0/SGRH-SCZ.git
cd SGRH-SCZ
cp .env.example .env
pnpm install
```

### 2. Inicializar PostgreSQL, migraciones y datos semilla (primera vez)

```powershell
pnpm db:up             # Levanta PostgreSQL 15 en Docker (puerto 5434)
pnpm db:migrate        # Aplica migraciones y triggers en sgrh_scz
pnpm db:test:migrate   # Aplica migraciones y triggers en sgrh_scz_test
pnpm db:seed           # Pobla las 25 tablas reales (100 % idempotente)
```

### 3. Arrancar todo con un solo comando

```powershell
pnpm dev
```

Esto ejecuta [`scripts/dev.mjs`](scripts/dev.mjs): verifica PostgreSQL en Docker, compila `@sgrh/domain` y `@sgrh/api`, e inicia simultáneamente la API (`http://localhost:3001/api`) y el frontend (`http://localhost:3000`). Presiona `Ctrl+C` para detener ambos servicios limpiamente.

> Si en la primera ejecución `next dev` se detiene mostrando un recordatorio de seguridad de Next.js `16.4.3`, vuelve a ejecutar `pnpm dev` para continuar.

### 4. URLs y pruebas rápidas sugeridas para el docente

- **Interfaz Web:** http://localhost:3000 (redirige a `/login`, donde hay botones rápidos para elegir cualquiera de los 6 roles; la contraseña local es `SEED_DEFAULT_PASSWORD` definida en `.env`).
- **Healthcheck API:** http://localhost:3001/api/health (`{"status":"ok","database":"up",...}`).
- **Verificación pública QR (sin sesión, `RNF-02`):** http://localhost:3000/verificar/30402b46fab29a52976dc8af927b89f45a2e619999bcc8d0eaff8ba69f23aeaa (`CTR-2026-0001`, cero datos personales expuestos).
- **Caso candado sanitario (`RN-01`):** ingresa como `veterinario@sgrh-scz.org`, abre **`SCZ-2026-0001` (Toby)** en `/animales` e intenta emitir alta médica sin esterilización.
- **Revocatoria persistente (`H-WEB-06`):** ingresa como `admin@sgrh-scz.org` y visita `/seguimiento` para ver `EXP-2026-0001` (`Abierto`) y probar `OBS-03` sobre `CTR-2026-0004` (`FinalizadoExitoso`).
- **Suite automatizada (`9/9` suites, `44/44` tests):**

```powershell
pnpm typecheck   # Verifica TypeScript en @sgrh/domain, @sgrh/api y @sgrh/web
pnpm test        # Ejecuta Jest 30 contra PostgreSQL sgrh_scz_test
pnpm web:build   # Compila el build de producción de Next.js
```

### Alternativa: terminales separadas

```powershell
pnpm db:up      # 1. PostgreSQL en Docker (:5434)
pnpm api:dev    # 2. API NestJS (:3001/api — compila @sgrh/domain y usa node --watch dist/main.js)
pnpm web:dev    # 3. Frontend Next.js (:3000)
```

---

## Usuarios Semilla (RBAC)

La ejecución de `pnpm db:seed` crea o actualiza **18 usuarios** cubriendo los 6 roles RBAC (7 cuentas base + 11 adicionales) con contraseña hasheada mediante `bcrypt` (`$2b$`), utilizando la clave configurada en `SEED_DEFAULT_PASSWORD` (ver `.env.example`):

| Correo Electrónico | Nombre Completo | Rol (`RolUsuario`) |
| :--- | :--- | :--- |
| `admin@sgrh-scz.org` | Carlos Mendoza Rojas | `AdministradorRefugio` |
| `coordinador@sgrh-scz.org` | Mariela Justiniano Ortiz | `CoordinadorRescatesHogares` |
| `veterinario@sgrh-scz.org` | Dr. Rodrigo Salvatierra Paz | `MedicoVeterinarioAliado` |
| `evaluador@sgrh-scz.org` | Lucía Suárez Roca | `EvaluadorAdopciones` |
| `voluntario@sgrh-scz.org` | Andrea Céspedes Chávez | `VoluntarioHogarTemporal` |
| `voluntario2@sgrh-scz.org` | Diego Vaca Díez | `VoluntarioHogarTemporal` |
| `postulante@sgrh-scz.org` | Fernanda Gutiérrez Ribera | `PostulanteAdoptante` |

*Cuentas adicionales sembradas (`11`):* `coordinador2@sgrh-scz.org` (`CoordinadorRescatesHogares`), `veterinario2@sgrh-scz.org` (`MedicoVeterinarioAliado`), `voluntario3..6@sgrh-scz.org` (`VoluntarioHogarTemporal`, 6 hogares totales) y `postulante2..6@sgrh-scz.org` (`PostulanteAdoptante`, 6 postulantes totales).

> **Seguridad:** No se incluye ninguna contraseña en este documento. Consulta la variable `SEED_DEFAULT_PASSWORD` en [`.env.example`](.env.example) o en tu `.env` local (solo para desarrollo).

---

## Datos Semilla Verificados (25 Tablas) y Hashes QR de Prueba

`pnpm db:seed` es 100 % idempotente (dos corridas consecutivas mantienen exactamente los mismos conteos sobre las 25 tablas reales de [`schema.ts`](apps/api/src/db/schema.ts); `bitacora_auditoria_transversal` y `desglose_puntaje` no existen como tablas físicas):

- **Usuarios y Catálogos:** `usuario: 18`, `veterinaria_aliada: 5`, `protocolo_sanitario_especie: 11`.
- **Rescate y Animales:** `reporte_rescate: 20`, `animal_rescatado: 18` (`Reportado: 2`, `EnCuarentena: 2`, `EnTratamiento: 3`, `ListoParaAdopcion: 5`, `EnProcesoAdopcion: 2`, `Adoptado: 3`, `CerradoExitoso: 1`), `ficha_identificacion: 18`, `evaluacion_conductual: 18`, `historial_estado_animal: 70`.
- **Hogares Temporales:** `voluntario_hogar_paso: 6`, `capacidad_hogar: 6` (`9/11` cupos ocupados sincronizados con asignaciones activas), `asignacion_hogar_temporal: 16`, `bitacora_cuidado_hogar: 16`, `solicitud_relevo_hogar: 3`.
- **Protocolo Sanitario:** `aplicacion_vacuna_tratamiento: 65`, `registro_esterilizacion: 13`, `alta_medica_adopcion: 12`.
- **Adopciones y Seguimiento:** `postulante_adoptante: 6`, `solicitud_adopcion: 15`, `cuestionario_evaluacion: 14`, `visita_domiciliaria_previa: 8`, `contrato_adopcion_responsable: 4`, `calendario_seguimiento: 12`, `reporte_visita_post_adopcion: 6`, `alerta_riesgo_bienestar: 4`, `expediente_revocatoria_rescate: 1`.

**Casos clave y KPIs iniciales (`GET /api/dashboard/kpis`):**
- `SCZ-2026-0001` (**Toby**, `EnTratamiento`): vacunas obligatorias completas sin esterilización (ideal para probar bloqueo `RN-01`).
- `EXP-2026-0001` (`Abierto`, sobre `CTR-2026-0002`, causal `CondicionesInadecuadas`): visible en `GET /api/seguimiento/revocatorias` y `/seguimiento`.
- **KPIs verificados:** `total_animales: 18`, `cupos_hogares_ocupados: 9`, `capacidad_hogares_total: 11`, `cumplimiento_seguimiento_pct: 41.67`, `alertas_abiertas_alta_critica: 1`.

**Hashes QR SHA-256 deterministas (`SHA256("SGRH-SCZ-SEED-QR:" + numero_contrato)`):**

| Contrato | Estado | Ruta Pública (`/verificar/:hashQr`) |
| :--- | :--- | :--- |
| `CTR-2026-0001` (`SCZ-2026-0015`) | `Vigente` | `30402b46fab29a52976dc8af927b89f45a2e619999bcc8d0eaff8ba69f23aeaa` |
| `CTR-2026-0002` (con `EXP-2026-0001`) | `Vigente` | `0b69783cd45f4c28a526ac2142178a3cac61ad6a0d44f1a599d5a1413cd7cffe` |
| `CTR-2026-0003` | `Vigente` | `6286b3910e3d4557fb43e5c311bca881353647b757d32880ae59575287303d46` |
| `CTR-2026-0004` | `FinalizadoExitoso` | `c4cbb3da712da9d09912fccd8dabd36ffe2cd2e1f24e8ccd1e2edb5adc4f13b6` |

---

## Nota sobre Instalación Offline y Certificados TLS Locales

Si el entorno presenta un error de verificación TLS contra `https://registry.npmjs.org/` (`SEC_E_UNTRUSTED_ROOT` / `UNABLE_TO_VERIFY_LEAF_SIGNATURE`), **no desactives** `strict-ssl` ni la validación TLS de Node/npm. El proyecto soporta instalación determinista desde el store local de `pnpm` mediante:

```powershell
pnpm install --offline --frozen-lockfile
```

Las resoluciones necesarias para compatibilidad con el store offline quedan declaradas explícitamente en la sección `pnpm.overrides` de [`package.json`](package.json). Además, [`pnpm-lock.yaml`](pnpm-lock.yaml) incluye como `optionalDependencies` verificadas (`integrity` SHA-512, `cpu: [x64]`, `os: [win32]`) los binarios nativos `@tailwindcss/oxide-win32-x64-msvc@4.3.3` y `@next/swc-win32-x64-msvc@16.4.3` para habilitar `next build` con Turbopack y Tailwind CSS v4 sin acceso a red (`DEF-07`).
