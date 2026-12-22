# Plan de Aseguramiento y Control de Calidad (ISO/IEC 25010) — SGRH-SCZ

- **Unidad:** Criterio 3 — Calidad de Sistemas en los Ciclos de Desarrollo (`Programación IV`)
- **Universidad:** Universidad Privada Domingo Savio (UPDS) — Sede Santa Cruz
- **Proyecto:** SGRH-SCZ (Sistema Integral de Gestión de Refugios de Animales, Hogares Temporales y Adopciones con Seguimiento)
- **Docente:** David Serrudo
- **Autor / Único Integrante:** Diego Valverde
- **Eje Transversal:** Ética y Prosocialidad
- **ODS Vinculado:** ODS 9 — Industria, innovación e infraestructura

---

## 1. Resumen de Conceptos de Calidad

- **Aseguramiento de la Calidad (QA — Quality Assurance):** Enfoque **preventivo** orientado a los procesos de ingeniería. Busca evitar que los defectos se introduzcan mediante estándares de codificación, diseño en cuatro capas desacopladas (`Presentación -> Aplicación -> Dominio <- Persistencia`), revisiones de esquema 3FN y definición de criterios de aceptación antes de programar.
- **Control de Calidad (QC — Quality Control):** Enfoque **detectivo** orientado al producto software. Consiste en ejecutar pruebas unitarias, de integración transaccional, seguridad RBAC y rendimiento sobre el sistema construido para identificar defectos, corregirlos y verificar su cierre mediante *re-testing*.
- **Modelo ISO/IEC 25010:** Estándar internacional que evalúa la calidad del producto software mediante ocho características (entre ellas Adecuación Funcional, Fiabilidad, Seguridad, Usabilidad, Eficiencia de Desempeño y Mantenibilidad), desglosadas en subcaracterísticas con métricas y umbrales verificables.

---

## 2. Control de Calidad por Etapa del Ciclo de Desarrollo (SDLC)

| Etapa del Ciclo de Desarrollo | Fase SGRH-SCZ | Tipo | Controles de Calidad Aplicados | Evidencia / Artefacto Verificable |
| :--- | :--- | :--- | :--- | :--- |
| **1. Análisis de Requerimientos** | Documentación base | QA | Revisión cruzada de PRD, SRS (ISO/IEC/IEEE 29148) y trazabilidad de 5 reglas críticas (`RN-01` a `RN-05`) y 6 roles RBAC. | [01-PRD.md](01-PRD.md), [02-SRS.md](02-SRS.md) |
| **2. Diseño Arquitectónico y BD** | Fase 1 | QA | Auditoría del esquema relacional de 25 tablas en 3FN (`usuario` + 24 entidades), 30 enums, 22 `CHECK`, 3 índices únicos parciales, 4 triggers `append-only`/anti-`DELETE` y 2 máquinas de estado finitas sin estados muertos. | [03-ARQUITECTURA-Y-BD.md](03-ARQUITECTURA-Y-BD.md), migraciones SQL |
| **3. Implementación Modular** | Fases 1–4 + UI Web | QA | Tipado estricto TypeScript (`tsc --noEmit` en `@sgrh/domain`, `@sgrh/api` y `@sgrh/web`), aislamiento puro de `@sgrh/domain` (0 dependencias externas), **10 familias Strategy** backend + **2 registros Strategy UI** ([06-PATRON-STRATEGY.md](06-PATRON-STRATEGY.md)), revisión estática de seguridad en `apps/web/src` (`0` `dangerouslySetInnerHTML`, `0` `innerHTML`, `0` `eval(`, `0` `: any`/`as any`, `0` contraseñas embebidas), `bcrypt`, `optionalSafeUrl` y RBAC *fail-closed*. | `pnpm install --offline --frozen-lockfile`, `pnpm typecheck`, `pnpm api:build`, `pnpm web:build` |
| **4. Pruebas Unitarias e Integración** | Fases 1–5 + QA Chrome | QC | Ejecución automatizada en **Jest 30** sobre BD aislada (`sgrh_scz_test`) cubriendo `CP-01` a `CP-05`, 12 pruebas de integridad SQL, 8 pruebas unitarias de las 10 familias Strategy, `strategy-api-e2e.spec.ts` (`3/3`) y `extended-api-e2e.spec.ts` (`3/3`). Seed masivo idempotente en 25 tablas reales (2 corridas idénticas). En frontend: `pnpm web:build` (`10/10` páginas estáticas incl. `/icon.svg`) y QA Chrome en vivo sobre `/login` y `/verificar/30402b46...` (`CTR-2026-0001`, `Vigente`, 0 PII, 0 errores consola/CSP). | `pnpm test --verbose` (`9/9` suites, `44/44` tests, `20,288 s`); `pnpm api:build` (`EXIT 0`); `pnpm web:build` (`EXIT 0`, `10/10`); Chrome QA rutas públicas PASS |
| **5. Auditoría, Defectos y Cierre** | Fases 1–5 | QC | Auditoría técnica/seguridad backend y frontend, cierre de `DEF-01`..`DEF-09`, `OBS-01`/`OBS-03` y `H-WEB-03`..`H-WEB-12` + `H-WEB-14`..`H-WEB-16`; seguimiento explícito de pendientes `H-WEB-01` (Next.js `16.4.3`), `H-WEB-02` (JWT en `localStorage`) y `H-WEB-13` (recorrido autenticado Chrome). | [05-CASOS-PRUEBA-Y-DEFECTOS.md](05-CASOS-PRUEBA-Y-DEFECTOS.md) |

---

## 3. Atributos de Calidad ISO/IEC 25010 y Forma de Medición

| Característica ISO/IEC 25010 | Subcaracterística Clave | Aplicación en SGRH-SCZ | Fórmula / Método de Medición | Meta Esperada |
| :--- | :--- | :--- | :--- | :--- |
| **1. Adecuación Funcional** | Corrección funcional | Cumplimiento estricto de candados lógicos: `RN-01` (Alta Médica obligatoria), `RN-03` (compatibilidad hogar-animal) y `RN-04` (exclusividad de adjudicación). | `(Intentos inválidos bloqueados correctamente / Total de intentos inválidos ejecutados) × 100` | **100 %** (`0 %` adopciones sin alta médica) |
| **2. Fiabilidad** | Tolerancia a fallos e integridad | Control de cupos en `capacidad_hogar` (`RN-02`), adjudicación ACID con bloqueo optimista (`version`, `RNF-03`) y prohibición de `SQL DELETE` (`RNF-04`). | `Cantidad de inconsistencias (cupos negativos o doble adopción) ante peticiones concurrentes` | **0 inconsistencias** |
| **3. Seguridad** | Confidencialidad y responsabilidad | Protección de CI, dirección y teléfono (`RNF-02`), contraseñas con `bcrypt` (`RNF-01`), RBAC (`CP-05`) y trazabilidad `append-only` en `historial_estado_animal`. | `(Accesos no autorizados denegados con HTTP 403 o error de dominio / Total de pruebas de intrusión) × 100` | **100 %** |
| **4. Usabilidad** | Protección contra errores y operabilidad | Interfaz responsiva `apps/web` (`overflow-x-hidden`, sidebar fija `lg:pl-64`, drawer móvil, grids `sm:grid-cols-2`), botones bloqueados con explicación (`RN-01`) y navegación de 6 secciones adaptada por `RoleNavigationContext`. | Verificación estática CSS/layout + `Tasa de éxito sin asistencia` y `Tiempo promedio de registro en móvil` | CSS verificado (`40274` bytes) · **Pendiente QA visual en vivo (`375×812 px`)** |
| **5. Eficiencia de Desempeño** | Comportamiento temporal | Consultas indexadas de filtrado de animales disponibles, hogares con cupo libre y dashboard gerencial (`RNF-06`). | `Tiempo de respuesta (percentil 95) en consultas con hasta 10.000 registros` | **≤ 1,5 segundos** *(prueba de carga 10k pendiente)* |
| **6. Mantenibilidad** | Modularidad, capacidad de prueba y extensibilidad (OCP) | Separación en 4 capas con núcleo `@sgrh/domain` puro, **10 familias Strategy** backend + **2 registros Strategy UI** (`RoleNavigationContext`, `statusBadgeRegistry`) y suite automatizada reproducible en Docker. | `(Errores TS = 0)` + `(Dependencias externas en @sgrh/domain = 0)` + `100 % suites backend + build/SSR frontend` | **0 errores TS** / **0 acoplamiento** / **`9/9` suites + `web:build` EXIT 0** |

### 3.1 Estado Verificado del Frontend (`apps/web`) y Cierre de Hardening — Evidencias y Pendientes

- **Instalación reproducible offline:** `pnpm install --offline --frozen-lockfile` → `EXIT 0` (`Packages: +4`), tras añadir `@tailwindcss/oxide-win32-x64-msvc@4.3.3` y `@next/swc-win32-x64-msvc@16.4.3` como `optionalDependencies` verificadas en `pnpm-lock.yaml` (`DEF-07`).
- **Tipado, compilaciones y tests:** `pnpm typecheck` (`@sgrh/domain`, `@sgrh/api`, `@sgrh/web`) → `EXIT 0`; `pnpm api:build` (`@sgrh/domain` → `dist/` y `@sgrh/api` → `dist/`) → `EXIT 0`; `pnpm web:build` (Next.js `16.4.3` + Turbopack + Tailwind CSS `4.3.3`, tras retry por aviso de seguridad Next.js `16.4.3`) → `EXIT 0`, **`10/10` páginas estáticas** incl. `/icon.svg`; `pnpm test --verbose` → **`9/9` suites, `44/44` tests aprobados** (`20,288 s`).
- **Headers de seguridad verificados en vivo:** `apps/api/src/main.ts` deshabilita `x-powered-by` (verificado: `null`, `H-WEB-16`); `apps/web/next.config.ts` establece `poweredByHeader: false` + 5 headers incluyendo `Content-Security-Policy` (`H-WEB-03`).
- **Verificación de endpoint nuevo y seed masivo (`25` tablas):** `GET /api/seguimiento/revocatorias` verificado en vivo (Admin `200` `count: 1`, Evaluador `200`, Voluntario `403`, Postulante `403`, sin PII); denuncia externa sobre contrato finalizado `CTR-2026-0004` rechazada con `422` (`OBS-03`); seed idempotente con 2 corridas consecutivas idénticas y KPIs reales (`total_animales: 18`, `cupos_hogares_ocupados: 9`, `capacidad_hogares_total: 11`, `cumplimiento_seguimiento_pct: 41.67`, `alertas_abiertas_alta_critica: 1`).
- **Seguridad estática (`packages/domain/src`, `apps/api/src`, `apps/web/src`):** `0` `dangerouslySetInnerHTML`, `0` `innerHTML`, `0` `eval(`, `0` `new Function`, `0` `: any`/`as any`, `0` `console.log(` y `0` contraseñas embebidas.
- **Aviso de seguridad de dependencia (`H-WEB-01`, pendiente de decisión):** `next build` reporta vulnerabilidad conocida en **Next.js `16.4.3`** sugiriendo `next upgrade --agent=security` (ref. `https://registry.npmjs.org/-/npm/v1/security/advisories/bulk`), sujeto a conectividad TLS online.
- **QA visual interactiva en Chrome post-corrección (API `3001` + Web `3000` + PostgreSQL `5434`):** **PASS en rutas públicas.** `/login` (`0` errores consola, `0` `404` de `/favicon.ico` gracias a `icon.svg`, `cursor: pointer`, aviso `.env` sin huérfano; aviso benigno DevTools por `type="date"` + `autoComplete="bday"`) y `/verificar/30402b46fab29a52976dc8af927b89f45a2e619999bcc8d0eaff8ba69f23aeaa` (`HTTP 200`, banner verde *"Contrato Auténtico Verificado"*, `CTR-2026-0001`, `SCZ-2026-0015`, `Vigente`, `0` PII, `0` errores CSP/consola, escritorio y móvil `375×812`). Servidores detenidos al cierre. Pendientes: `H-WEB-01` (Next.js), `H-WEB-02` (JWT en `localStorage`) y `H-WEB-13` (recorrido autenticado en Chrome).

---

## 4. Vinculación con Ética, Prosocialidad y ODS 9

- **Ética y Prosocialidad:** El sistema previene el maltrato, el abandono reincidente y los riesgos zoonóticos mediante candados técnicos que impiden entregas irresponsables (`RN-01`, `RN-03`), a la vez que protege la privacidad de adoptantes y voluntarios (`RNF-02`) al restringir cédulas de identidad, domicilios y teléfonos en verificaciones públicas por QR.
- **ODS 9 (Industria, innovación e infraestructura):** `SGRH-SCZ` sustituye procesos informales en mensajería y hojas de cálculo por una infraestructura digital resiliente, auditable y reproducible en contenedores Docker, elevando la capacidad operativa de refugios y clínicas veterinarias aliadas en Santa Cruz de la Sierra.

---

## 5. Análisis Crítico de la Norma ISO/IEC 25010 en un Proyecto Pequeño

### 5.1 ¿Qué aporta la norma al proyecto?
1. **Elimina la subjetividad:** Transforma requisitos ambiguos (*"que el sistema sea seguro y rápido"*) en umbrales verificables (`100 % bloqueo RBAC`, `<= 1,5 s` de latencia).
2. **Priorización basada en riesgo operativo:** Enfoca el esfuerzo técnico en los atributos críticos del dominio (integridad clínica y transaccional) en lugar de dispersarse en detalles secundarios.
3. **Estándar común de evaluación:** Establece un marco objetivo para que el equipo de desarrollo y el docente verifiquen criterios profesionales de calidad.

### 5.2 ¿Qué limitaciones tiene para un proyecto pequeño o académico?
1. **Sobrecarga documental (*Overhead*):** La norma contempla 8 características y 31 subcaracterísticas; intentar evaluarlas todas en un equipo reducido consume horas valiosas de programación.
2. **Ausencia de métricas prescriptivas:** ISO/IEC 25010 define *qué* atributos evaluar, pero no entrega fórmulas matemáticas ni umbrales estándar, obligando a diseñar métricas propias.
3. **Costo de infraestructura y pruebas:** Validar eficiencia bajo altos volúmenes de datos exige generar datos sintéticos masivos y mantener suites automatizadas cuyo esfuerzo debe acotarse al alcance semestral.
