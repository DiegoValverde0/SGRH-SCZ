# Arquitectura Lógica, Base de Datos (24 Entidades) y Hoja de Ruta — SGRH-SCZ

## 1. Arquitectura Lógica en Cuatro Capas

El sistema `SGRH-SCZ` implementa una arquitectura en cuatro capas desacopladas para evitar dependencias circulares y facilitar la generación incremental de código:

1. **Capa de Presentación (Web MVC / Controladores REST):** Vistas responsivas segmentadas por rol, formularios con validación en cliente y servidor, renderizado de contratos PDF, generación de códigos QR y endpoint público de verificación QR.
2. **Capa de Aplicación (Servicios de Aplicación y DTOs):** Orquesta casos de uso, coordina transacciones ACID con bloqueo optimista, ejecuta el algoritmo de scoring de idoneidad y despacha notificaciones y alertas tempranas.
3. **Capa de Dominio (Entidades, Enumeraciones y Reglas de Negocio):** Encapsula las 24 entidades del dominio, las 2 máquinas de estado finitas (`FSM`) y la verificación estricta de invariantes (`RN-01` a `RN-05`).
4. **Capa de Persistencia (ORM y Base de Datos Relacional):** Repositorios, migraciones versionadas, restricciones `CHECK` / `UNIQUE`, índices compuestos y tablas de auditoría `append-only`.

> **Regla de Dependencia:** `Presentación -> Aplicación -> Dominio <- Persistencia`. La capa de Dominio no debe depender de librerías web ni de detalles del framework.

---

## 2. Diccionario de Datos Relacional (24 Entidades en 3FN)

*(Nota: Además de las 24 entidades de negocio listadas a continuación, el sistema incorpora la tabla transversal `Usuario` con `id`, `nombre_completo`, `email` UNIQUE, `password_hash`, `rol` Enum y `activo` Bool).*

### 2.1 Módulo 1: Rescate e Ingreso (5 Entidades)

| Entidad | Atributos Principales | Restricciones e Índices | Relaciones |
| :--- | :--- | :--- | :--- |
| `ReporteRescate` | `id` (PK), `codigo_reporte`, `fecha_hora_reporte`, `zona_ubicacion`, `latitud`, `longitud`, `descripcion_situacion`, `urgencia` (Enum), `estado_reporte` (Enum), `registrado_por_id` (FK) | `codigo_reporte` UNIQUE; `urgencia` IN (`Baja`, `Media`, `Alta`, `Critica`) | `1:N` con `AnimalRescatado` |
| `AnimalRescatado` | `id` (PK), `codigo_unico_animal`, `nombre_temporal`, `especie` (Enum), `raza_mestizaje`, `sexo` (Enum), `edad_estimada_meses`, `tamano` (Enum), `estado_actual` (Enum), `fecha_ingreso`, `reporte_rescate_id` (FK) | `codigo_unico_animal` UNIQUE (ej. `SCZ-2026-0001`); índice en `estado_actual` | `N:1` con `ReporteRescate`; `1:1` con `FichaIdentificacion`; `1:N` con `HistorialEstadoAnimal` |
| `FichaIdentificacion` | `id` (PK), `animal_id` (FK, UNIQUE), `color_pelaje`, `senas_particulares`, `peso_ingreso_kg`, `numero_microchip`, `foto_principal_url`, `observaciones_fisicas` | `animal_id` UNIQUE; `numero_microchip` UNIQUE NULLABLE | `1:1` con `AnimalRescatado` |
| `EvaluacionConductual` | `id` (PK), `animal_id` (FK), `fecha_evaluacion`, `nivel_energia` (1-5), `apto_con_perros` (Bool), `apto_con_gatos` (Bool), `apto_con_ninos` (Bool), `requiere_patio_cerrado` (Bool), `observaciones_conducta`, `evaluador_id` (FK) | `nivel_energia` CHECK (`1..5`) | `N:1` con `AnimalRescatado` (admite reevaluaciones) |
| `HistorialEstadoAnimal` | `id` (PK), `animal_id` (FK), `estado_anterior` (Enum), `estado_nuevo` (Enum), `fecha_cambio`, `motivo_cambio`, `usuario_responsable_id` (FK) | Tabla `append-only` (prohibido `UPDATE` y `DELETE`) | `N:1` con `AnimalRescatado` |

### 2.2 Módulo 2: Hogares Temporales (5 Entidades)

| Entidad | Atributos Principales | Restricciones e Índices | Relaciones |
| :--- | :--- | :--- | :--- |
| `VoluntarioHogarPaso` | `id` (PK), `usuario_id` (FK, UNIQUE), `ci_documento`, `telefono_contacto`, `zona_domicilio`, `tipo_vivienda` (Enum), `tiene_patio_cerrado` (Bool), `estado_habilitacion` (Enum), `fecha_alta` | `ci_documento` UNIQUE; `estado_habilitacion` IN (`Activo`, `Pausado`, `Suspendido`) | `1:1` con `CapacidadHogar`; `1:N` con `AsignacionHogarTemporal` |
| `CapacidadHogar` | `id` (PK), `voluntario_hogar_id` (FK, UNIQUE), `capacidad_maxima_total`, `cupos_ocupados_actuales`, `acepta_perros` (Bool), `acepta_gatos` (Bool), `acepta_cuarentena` (Bool), `acepta_cachorros` (Bool) | `CHECK (cupos_ocupados_actuales <= capacidad_maxima_total)` | `1:1` con `VoluntarioHogarPaso` |
| `AsignacionHogarTemporal` | `id` (PK), `animal_id` (FK), `voluntario_hogar_id` (FK), `fecha_inicio`, `fecha_fin_estimada`, `fecha_fin_real`, `estado_asignacion` (Enum), `notas_entrega` | Índice único parcial: solo 1 asignación `Activa` por `animal_id` | `N:1` con `AnimalRescatado` y `VoluntarioHogarPaso`; `1:N` con `BitacoraCuidadoHogar` |
| `BitacoraCuidadoHogar` | `id` (PK), `asignacion_id` (FK), `fecha_registro`, `estado_animo` (Enum), `apetito` (Enum), `observacion_diaria`, `evidencia_foto_url` | Índice compuesto (`asignacion_id`, `fecha_registro`) | `N:1` con `AsignacionHogarTemporal` |
| `SolicitudRelevoHogar` | `id` (PK), `asignacion_actual_id` (FK), `fecha_solicitud`, `fecha_limite_relevo`, `motivo_relevo` (Enum), `detalle_motivo`, `estado_solicitud` (Enum), `nueva_asignacion_id` (FK, NULL) | `estado_solicitud` IN (`Pendiente`, `EnBusqueda`, `Reasignado`, `Cancelado`) | `N:1` con `AsignacionHogarTemporal` |

### 2.3 Módulo 3: Protocolo Sanitario (5 Entidades)

| Entidad | Atributos Principales | Restricciones e Índices | Relaciones |
| :--- | :--- | :--- | :--- |
| `VeterinariaAliada` | `id` (PK), `nombre_clinica`, `nit_registro`, `direccion`, `telefono_emergencia`, `convenio_activo` (Bool) | `nit_registro` UNIQUE | `1:N` con `AplicacionVacunaTratamiento` y `RegistroEsterilizacion` |
| `ProtocoloSanitarioEspecie` | `id` (PK), `especie` (Enum), `nombre_requisito`, `tipo_requisito` (Enum), `edad_minima_meses`, `es_obligatorio_adopcion` (Bool), `orden_secuencia` | `tipo_requisito` IN (`Vacuna`, `Desparasitacion`, `ExamenClinico`, `Esterilizacion`) | `1:N` con `AplicacionVacunaTratamiento` |
| `AplicacionVacunaTratamiento` | `id` (PK), `animal_id` (FK), `protocolo_id` (FK), `veterinaria_id` (FK), `veterinario_usuario_id` (FK), `fecha_aplicacion`, `fecha_proxima_dosis`, `lote_producto`, `observaciones` | Índice compuesto (`animal_id`, `protocolo_id`) | `N:1` con `AnimalRescatado`, `ProtocoloSanitarioEspecie` y `VeterinariaAliada` |
| `RegistroEsterilizacion` | `id` (PK), `animal_id` (FK, UNIQUE), `veterinaria_id` (FK), `veterinario_usuario_id` (FK), `fecha_cirugia`, `estado_procedimiento` (Enum), `motivo_exencion_temporal`, `fecha_compromiso_diferido` | `animal_id` UNIQUE; `estado_procedimiento` IN (`Realizada`, `ExentoPorEdad`, `ExentoPorSalud`) | `1:1` con `AnimalRescatado` |
| `AltaMedicaAdopcion` | `id` (PK), `animal_id` (FK, UNIQUE), `veterinario_usuario_id` (FK), `fecha_emision`, `codigo_certificado_sanitario`, `vigente` (Bool), `observaciones_finales` | `animal_id` UNIQUE; `codigo_certificado_sanitario` UNIQUE | `1:1` con `AnimalRescatado` |

### 2.4 Módulo 4: Proceso de Adopción (5 Entidades)

| Entidad | Atributos Principales | Restricciones e Índices | Relaciones |
| :--- | :--- | :--- | :--- |
| `PostulanteAdoptante` | `id` (PK), `usuario_id` (FK, UNIQUE), `ci_documento`, `fecha_nacimiento`, `ocupacion`, `direccion_domicilio`, `zona_ciudad`, `estado_postulante` (Enum) | `ci_documento` UNIQUE; edad mínima `>= 21` años | `1:N` con `SolicitudAdopcion` |
| `SolicitudAdopcion` | `id` (PK), `codigo_solicitud`, `animal_id` (FK), `postulante_id` (FK), `fecha_postulacion`, `puntaje_idoneidad`, `estado_solicitud` (Enum), `motivo_rechazo` | `codigo_solicitud` UNIQUE; bloqueo de duplicidad activa por par (`animal_id`, `postulante_id`) | `N:1` con `AnimalRescatado` y `PostulanteAdoptante`; `1:1` con `CuestionarioEvaluacion` y `VisitaDomiciliariaPrevia` |
| `CuestionarioEvaluacion` | `id` (PK), `solicitud_id` (FK, UNIQUE), `tipo_vivienda` (Enum), `es_vivienda_propia` (Bool), `autorizacion_arrendador` (Bool), `tiene_cerramiento` (Bool), `hay_ninos_menores` (Bool), `otras_mascotas_detalle`, `horas_solo_al_dia`, `presupuesto_mensual_estimado`, `puntaje_calculado` | `solicitud_id` UNIQUE; `horas_solo_al_dia` CHECK (`0..24`) | `1:1` con `SolicitudAdopcion` |
| `VisitaDomiciliariaPrevia` | `id` (PK), `solicitud_id` (FK, UNIQUE), `evaluador_usuario_id` (FK), `fecha_programada`, `fecha_realizada`, `resultado_visita` (Enum), `hallazgos_entorno`, `evidencia_fotografica_url` | `solicitud_id` UNIQUE; `resultado_visita` IN (`Aprobada`, `Condicionada`, `Rechazada`) | `1:1` con `SolicitudAdopcion` |
| `ContratoAdopcionResponsable` | `id` (PK), `solicitud_id` (FK, UNIQUE), `numero_contrato`, `hash_verificacion_qr`, `fecha_firma`, `fecha_entrega_animal`, `clausulas_especiales`, `documento_pdf_url`, `estado_contrato` (Enum) | `solicitud_id` UNIQUE; `numero_contrato` UNIQUE; `hash_verificacion_qr` UNIQUE | `1:1` con `SolicitudAdopcion`; `1:N` con `CalendarioSeguimiento` |

### 2.5 Módulo 5: Seguimiento y Protección (4 Entidades)

| Entidad | Atributos Principales | Restricciones e Índices | Relaciones |
| :--- | :--- | :--- | :--- |
| `CalendarioSeguimiento` | `id` (PK), `contrato_id` (FK), `numero_hito` (`1`, `2`, `3`), `tipo_verificacion` (Enum), `fecha_programada`, `fecha_limite_tolerancia`, `estado_hito` (Enum) | Índice único compuesto (`contrato_id`, `numero_hito`) | `N:1` con `ContratoAdopcionResponsable`; `1:1` con `ReporteVisitaPostAdopcion` |
| `ReporteVisitaPostAdopcion` | `id` (PK), `calendario_seguimiento_id` (FK, UNIQUE), `evaluador_usuario_id` (FK), `fecha_ejecucion`, `condicion_fisica` (Enum), `estado_entorno` (Enum), `carnet_vacunas_al_dia` (Bool), `calificacion_general` (Enum), `observaciones`, `evidencia_url` | `calendario_seguimiento_id` UNIQUE; `calificacion_general` IN (`Optimo`, `Aceptable`, `Deficiente`, `Critico`) | `1:1` con `CalendarioSeguimiento`; `1:N` con `AlertaRiesgoBienestar` |
| `AlertaRiesgoBienestar` | `id` (PK), `contrato_id` (FK), `reporte_visita_id` (FK, NULL), `fecha_generacion`, `origen_alerta` (Enum), `severidad` (Enum), `descripcion_riesgo`, `estado_alerta` (Enum), `resolucion_tomada` | `origen_alerta` IN (`AtrasoHito`, `CalificacionDeficiente`, `DenunciaExterna`, `IncumplimientoEsterilizacion`) | `N:1` con `ContratoAdopcionResponsable` |
| `ExpedienteRevocatoriaRescate` | `id` (PK), `contrato_id` (FK), `alerta_origen_id` (FK), `codigo_expediente`, `fecha_apertura`, `causal_revocatoria` (Enum), `fecha_ejecucion_recuperacion`, `estado_expediente` (Enum), `acta_recuperacion_url` | `codigo_expediente` UNIQUE | `N:1` con `ContratoAdopcionResponsable` y `AlertaRiesgoBienestar` |

---

## 3. Diseño UI/UX y Pantallas Base (Figma / Stitch)

La interfaz sigue un diseño SaaS limpio y minimalista con cumplimiento de las **10 heurísticas de Nielsen**, **ISO 9241-110** y contraste **WCAG AA**:
- **Tokens visuales:** Fondo `#F8FAFC`, tarjetas `#FFFFFF` con borde `#E2E8F0`, tipografía `Inter`, primario verde esmeralda `#0D9488`, alertas ámbar `#F59E0B` y bloqueos rojo `#EF4444`.
- **Navegación persistente:** Barra lateral fija con **6 secciones** segmentadas dinámicamente por `RoleNavigationContext` (`1. Panel General`, `2. Rescates y Animales`, `3. Hogares Temporales`, `4. Adopciones`, `5. Seguimiento`, `6. Catálogos y Usuarios`) y barra superior con buscador global (`/animales?q=`), rol activo y modal de ayuda rápida.
- **9 Rutas Implementadas (`apps/web/src/app/`):**
  1. **Acceso y Auto-registro (`/login`):** Pestañas `Iniciar sesión` y `Quiero adoptar` (`PostulanteAdoptante`, `>= 21` años), selector rápido de correos semilla sin contraseñas embebidas.
  2. **Panel General y Rescate Rápido (`/`):** 4 tarjetas KPI, barras de distribución por estado FSM, tarjetas de animales recientes y modal `+ Nuevo Rescate` con resultado de `PrioridadRescateContext`.
  3. **Catálogo y Ficha del Animal (`/animales`, `/animales/[id]`):** Filtros por especie/estado/búsqueda, stepper de 6 estados, ficha biométrica (`RF-02`), evaluación conductual, checklist sanitario, vacunas/esterilización, botón `Emitir Alta Médica para Adopción` bloqueado con candado visual `RN-01` e historial inmutable `append-only`.
  4. **Hogares Temporales, Bitácora y Relevos (`/hogares`):** Filtros de 1 clic (`Solo con cupo libre`, `Acepta cuarentena`, `Perros`, `Gatos`, `Limpiar filtros`), selector de estrategia de ranking, barras de cupos (`X de Y cupos`), gestión de capacidad con bloqueo optimista, bitácora diaria y reasignación atómica de relevos.
  5. **Evaluación de Adopción y Contrato QR (`/adopciones`):** Panel dual con `ScoreGauge` (`0–100 pts`), desglose y reglas duras `RN-03`, perfil Strategy (`Estandar`/`AltaEnergia`), visita domiciliaria (`RF-11`), aprobación exclusiva (`RN-04`), retiro, vista previa QR local (`QrCodePreview` con `qrcode`) y descarga PDF `1.4`.
  6. **Verificación Pública QR (`/verificar/[hashQr]`):** Ruta sin sesión que proyecta solo `numero_contrato`, `codigo_unico_animal`, `fecha_entrega_animal` y `estado_contrato` (`0` PII, `RNF-02`).
  7. **Calendario de Seguimiento Post-Adopción (`/seguimiento`):** Línea de tiempo `Día 30`, `Día 90` y `Día 180`, calificación de visitas, verificación de atrasos/esterilizaciones vencidas, denuncia externa, resolución de alertas (`RN-05`) y apertura/ejecución de revocatorias (`RF-15`).
  8. **Catálogos y Usuarios (`/admin`):** Pestañas `Veterinarias aliadas`, `Protocolos sanitarios` y `Usuarios` (exclusivo de `AdministradorRefugio`).

---

## 4. Orden de Implementación Incremental (Para Agentes IA)

Ejecutar estrictamente en este orden para evitar errores de compilación y dependencias circulares:

1. **Fase 1 — Base de Datos y Núcleo de Dominio [Completado]:** Crear las 24 entidades + `Usuario`, enumeraciones, restricciones `UNIQUE`/`CHECK`, migraciones iniciales y seeders (zonas de Santa Cruz de la Sierra, protocolos sanitarios caninos y felinos, y usuarios de prueba por cada uno de los 6 roles; `seed.ts` bloquea la clave fallback si `NODE_ENV === 'production'`).
2. **Fase 2 — Módulos 1 y 2 (Ingreso y Tránsito) [Backend + UI Completados]:** Implementados controladores REST (`RescatesModule`, `HogaresModule`), FSM de `AnimalRescatado` con guardas Strategy y `HistorialEstadoAnimal` (`append-only`), servicio transaccional de `AsignacionHogarTemporal` (`RN-02`), y vistas `/`, `/animales`, `/animales/[id]` y `/hogares`.
3. **Fase 3 — Módulo 3 (Motor Clínico) [Backend + UI Completados]:** Desarrollado `SanitarioModule` con verificador Strategy de `ProtocoloSanitarioEspecie`, emisión/revocación de `AltaMedicaAdopcion` (`RN-01`) y panel clínico integrado en `/animales/[id]`.
4. **Fase 4 — Módulos 4 y 5 (Adopción, QR y Seguimiento) [Backend + UI Completados]:** Implementados `AdopcionesModule` (`RN-03`, `RN-04`, PDF `1.4` con hash SHA-256 y verificación pública QR sin PII `RNF-02`), `UsuariosModule`, `CatalogosModule`, `SeguimientoModule` (4 estrategias `RN-05`, resolución y revocatorias) y vistas `/login`, `/adopciones`, `/verificar/[hashQr]`, `/seguimiento` y `/admin`.
5. **Fase 5 — Dashboard Gerencial, Frontend y QA [Completado · Recorrido Autenticado Chrome y Carga 10k Pendientes]:** `DashboardModule`, suite Jest 30 (**`9/9` suites, `44/44` tests**, `20,288 s`), seed masivo idempotente en las 25 tablas reales, compilación `pnpm api:build` (`@sgrh/domain` → `dist/` + `@sgrh/api` → `dist/`) y `pnpm web:build` (`10/10` páginas estáticas incl. `/icon.svg`), hardening HTTP/CSP (`H-WEB-03`, `H-WEB-16`) y QA Chrome en vivo de `/login` y `/verificar/30402b46...` (`CTR-2026-0001`, `Vigente`, 0 PII). Queda pendiente el recorrido autenticado interactivo en Chrome (`H-WEB-13`), la decisión sobre actualización de Next.js `16.4.3` (`H-WEB-01`), migración de JWT a cookie `HttpOnly` (`H-WEB-02`) y prueba de carga `<= 1,5 s` con 10.000 registros.

---

## 5. Decisiones Técnicas de Implementación (Fase 1)

En la Fase 1 se materializaron la base de datos relacional en PostgreSQL, las migraciones SQL versionadas y la capa de dominio compartida bajo un monorepo `pnpm`:

### 5.1 Stack Tecnológico Adoptado
- **Monorepo (`pnpm@10.33.0`):** Espacios de trabajo declarados en `pnpm-workspace.yaml` (`packages/*`, `apps/api` y `apps/web`).
- **Capa de Dominio (`packages/domain`, `@sgrh/domain`):** TypeScript `5.9.3` estricto sin dependencias externas de NestJS, Next.js, Drizzle ni `pg`, garantizando la regla de dependencia `Presentación -> Aplicación -> Dominio <- Persistencia`. Incluye [`tsconfig.build.json`](../packages/domain/tsconfig.build.json) y exporta `./dist/index.js` + `./dist/index.d.ts` (compilado antes de `@sgrh/api` en `pnpm api:build`, cerrando `DEF-08`), mientras `@sgrh/web` lo consume vía `transpilePackages: ['@sgrh/domain']`.
- **Backend API (`apps/api`, `@sgrh/api`):** NestJS `11.1.18` (con cabecera `x-powered-by` deshabilitada en [`main.ts`](../apps/api/src/main.ts), `H-WEB-16`, y `start:dev` compilado vía `tsc -p tsconfig.build.json && node --watch dist/main.js`, `DEF-09`; en la raíz `pnpm api:dev` compila antes `@sgrh/domain`), Drizzle ORM `0.45.4`, `drizzle-kit 0.31.11`, `pg 8.23.1`, `bcrypt 6.0.0` y `dotenv 16.6.1`, con endpoint inicial `GET /api/health` (`HealthController` + `DatabaseService`).
- **Lanzador Local Unificado (`pnpm dev`):** [`scripts/dev.mjs`](../scripts/dev.mjs) levanta PostgreSQL (`docker compose up -d --wait`), compila `@sgrh/domain` y `@sgrh/api` (`pnpm api:build`), e inicia simultáneamente API (`:3001/api`) y frontend (`:3000`) con cierre limpio ante `Ctrl+C` (sin advertencias `DEP0190`).
- **Frontend Web (`apps/web`, `@sgrh/web`):** Implementado con **Next.js `16.4.3` (App Router + Turbopack)**, **React `19.2.4`**, **Tailwind CSS `4.3.3`**, `lucide-react 1.8.0` y `qrcode 1.5.4` (véase [`apps/web/README.md`](../apps/web/README.md) y la Sección 7).
- **Base de Datos y Pruebas:** PostgreSQL `15` (`postgres:15-alpine` en `docker-compose.yml`, puerto `5434`, bases `sgrh_scz` y `sgrh_scz_test` con extensión `pgcrypto`) y suite automatizada sobre **Jest `30.3.0` + `ts-jest 29.4.9`**.

### 5.2 Columnas Complementarias Derivadas del SRS
Además de los atributos resumidos en las tablas de la Sección 2, el esquema físico (`apps/api/src/db/schema.ts`) incorpora columnas exigidas por los requerimientos del SRS:
- `reporte_rescate.foto_inicial_url`: soporte para la fotografía inicial del rescate (`RF-01`).
- `postulante_adoptante.telefono_contacto`: teléfono de contacto sujeto a control de visibilidad (`RNF-02`).
- `solicitud_adopcion.evaluador_usuario_id`: referencia nullable a `usuario.id` (`ON DELETE RESTRICT`) para asignar al evaluador responsable al programar la visita domiciliaria (`SRS §3.2`).
- `version`: entero (`DEFAULT 1`, `CHECK (version >= 1)`) en `animal_rescatado`, `capacidad_hogar`, `asignacion_hogar_temporal` y `solicitud_adopcion` para bloqueo optimista (`RNF-03`).
- `eliminado_en`: marca de tiempo nullable para borrado lógico (`RNF-04`) en `animal_rescatado`, `aplicacion_vacuna_tratamiento` y `contrato_adopcion_responsable`.
- `creado_en` y `actualizado_en`: marcas de auditoría (`timestamp(3)`) en `usuario` y las tablas mutables del modelo (se omiten deliberadamente en `historial_estado_animal` por ser estrictamente `append-only`).

### 5.3 Migraciones Versionadas, Restricciones y Triggers Implementados
Las migraciones viven en `apps/api/drizzle/` (indexadas en `meta/_journal.json`) y se aplican mediante `pnpm db:migrate` y `pnpm db:test:migrate`:
1. **`0000_init_sgrh_scz.sql`:** Crea las **`30` enumeraciones** (`pgEnum`), las **`25` tablas base** en el esquema `public` (`usuario` + 24 entidades de negocio), las **`38` claves foráneas** todas configuradas con `ON DELETE RESTRICT`, restricciones `UNIQUE` e índices B-tree de consulta.
2. **`0001_constraints_and_triggers.sql`** (respaldada por `apps/api/drizzle/sql/constraints-and-triggers.sql`):
   - **`22` restricciones `CHECK` (`chk_%`):** validación de formato `^SCZ-[0-9]{4}-[0-9]{4,}$` en `codigo_unico_animal`, `nivel_energia` (`1..5`), `horas_solo_al_dia` (`0..24`), edad mínima de `21` años en `postulante_adoptante`, consistencia de `registro_esterilizacion` (`Realizada` con `fecha_cirugia` o `ExentoPorEdad`/`ExentoPorSalud` con motivo y `fecha_compromiso_diferido`), rango `0 <= cupos_ocupados_actuales <= capacidad_maxima_total`, `version >= 1`, `numero_hito IN (1, 2, 3)` y consistencia de fechas y puntajes (`0..100`).
   - **`3` índices únicos parciales:** `uq_asignacion_activa_por_animal` (una asignación `Activa` por animal), `uq_solicitud_activa_animal_postulante` (sin postulaciones activas duplicadas por par animal-postulante) y `uq_solicitud_adjudicada_por_animal` (exclusividad de `Aprobada` o `ContratoFirmado` por animal, `RN-04`).
   - **`4` triggers PL/pgSQL:** `trg_historial_estado_append_only` (`BEFORE UPDATE OR DELETE` sobre `historial_estado_animal`, `SQLSTATE 55000`, `RF-03`) y `trg_animal_rescatado_no_delete`, `trg_aplicacion_vacuna_no_delete`, `trg_contrato_adopcion_no_delete` (`BEFORE DELETE`, `SQLSTATE 23001`, `RNF-04`).

### 5.4 Catálogo de Zonas de Santa Cruz de la Sierra
El módulo `packages/domain/src/catalogs/zonas-scz.ts` define el arreglo inmutable `ZONAS_SANTA_CRUZ` y el validador `esZonaSantaCruzValida` con **19 zonas** de Santa Cruz de la Sierra: `1er Anillo Centro`, `2do Anillo Norte`, `2do Anillo Sur`, `3er Anillo Interno`, `3er Anillo Externo`, `4to Anillo Norte`, `4to Anillo Sur`, `Equipetrol`, `Urbarí`, `Las Palmas`, `Sirari`, `Hamacas`, `Los Tusequis`, `Plan 3000`, `Villa 1ro de Mayo`, `Pampa de la Isla`, `Los Lotes`, `Radial 26` y `Urubó`.

### 5.5 Datos Semilla Idempotentes (`apps/api/src/db/seed.ts` — 25 Tablas Reales)
El seeder puebla de forma idempotente las 25 tablas físicas de `schema.ts` (verificado con 2 corridas consecutivas con conteos idénticos; `bitacora_auditoria_transversal` y `desglose_puntaje` no existen en el esquema):

| Módulo | Conteos Reales Verificados |
| :--- | :--- |
| Transversal | `usuario: 18` (6 roles RBAC: 7 base + 11 adicionales) |
| Mód. 1 — Rescate | `reporte_rescate: 20`, `animal_rescatado: 18` (`Reportado:2`, `EnCuarentena:2`, `EnTratamiento:3`, `ListoParaAdopcion:5`, `EnProcesoAdopcion:2`, `Adoptado:3`, `CerradoExitoso:1`), `ficha_identificacion: 18`, `evaluacion_conductual: 18`, `historial_estado_animal: 70` |
| Mód. 2 — Hogares | `voluntario_hogar_paso: 6`, `capacidad_hogar: 6` (`9/11` cupos ocupados sincronizados), `asignacion_hogar_temporal: 16`, `bitacora_cuidado_hogar: 16`, `solicitud_relevo_hogar: 3` |
| Mód. 3 — Sanitario | `veterinaria_aliada: 5`, `protocolo_sanitario_especie: 11`, `aplicacion_vacuna_tratamiento: 65`, `registro_esterilizacion: 13`, `alta_medica_adopcion: 12` |
| Mód. 4 — Adopciones | `postulante_adoptante: 6`, `solicitud_adopcion: 15`, `cuestionario_evaluacion: 14`, `visita_domiciliaria_previa: 8`, `contrato_adopcion_responsable: 4` (hashes SHA-256 deterministas `SGRH-SCZ-SEED-QR:<numero>`) |
| Mód. 5 — Seguimiento | `calendario_seguimiento: 12`, `reporte_visita_post_adopcion: 6`, `alerta_riesgo_bienestar: 4`, `expediente_revocatoria_rescate: 1` (`EXP-2026-0001`, `Abierto` sobre `CTR-2026-0002`) |

---

## 6. Refactorización con Patrón de Diseño Strategy (Fases 2–4)

Para desacoplar las políticas variables del negocio, cumplir el Principio Abierto/Cerrado (**OCP**) y permitir sustituir implementaciones en pruebas mediante inyección de dependencias en NestJS (`overrideProvider`), se implementó un núcleo genérico puro en [`packages/domain/src/strategies/strategy.ts`](../packages/domain/src/strategies/strategy.ts) (`NamedStrategy<TKey>` y `StrategyRegistry<TKey, TStrategy>` respaldado por `Map`, con `register`, `resolve`, `has`, `listKeys` y `getAll`, manteniendo `@sgrh/domain` libre de dependencias de NestJS, Drizzle y `pg`). La guía detallada con diagramas UML y ejemplos de extensión OCP se encuentra en [06-PATRON-STRATEGY.md](06-PATRON-STRATEGY.md).

En la capa API, [`StrategiesModule`](../apps/api/src/modules/strategies/strategies.module.ts) (`@Global()`) registra las **10 familias de estrategias** mediante tokens `Symbol` exportados desde [`strategy-tokens.ts`](../apps/api/src/modules/strategies/strategy-tokens.ts).

### 6.1 Catálogo de las 10 Familias de Estrategias

| # | Módulo / Ámbito | Interfaz y Contexto (`@sgrh/domain`) | Estrategias Concretas | Token DI (`StrategiesModule`) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Transversal — Seguridad / RBAC | `AuthorizationPolicyStrategy` / `RbacAuthorizationContext` (`23` acciones, incl. 3 de autoservicio de `PostulanteAdoptante`, `GESTIONAR_USUARIOS`, `GESTIONAR_CATALOGOS`, `VER_CATALOGO_ANIMALES`, `LISTAR_SOLICITUDES_ADOPCION` y `RETIRAR_SOLICITUD_PROPIA`) | Base `RoleListPolicyStrategy` y **7 políticas**: `SoloVeterinarioPolicyStrategy`, `OperativoRefugioPolicyStrategy`, `CuidadoHogarPolicyStrategy`, `EvaluacionAdopcionPolicyStrategy`, `SeguimientoPolicyStrategy`, `DatosPersonalesPolicyStrategy`, `AutoservicioPostulantePolicyStrategy` | `RBAC_CONTEXT` |
| 2 | Mód. 1 — Rescates (Prioridad) | `PrioridadRescateStrategy` / `PrioridadRescateContext` | `BajaPrioridadStrategy` (1440 min), `MediaPrioridadStrategy` (480 min), `AltaPrioridadStrategy` (120 min), `CriticaPrioridadStrategy` (15 min, cuarentena inmediata) | `PRIORIDAD_RESCATE_CONTEXT` |
| 3 | Mód. 1 — Rescates (Guardas FSM) | `AnimalTransitionGuardStrategy` / `AnimalTransitionContext` | `EnCuarentenaGuardStrategy`, `EnTratamientoGuardStrategy`, `ListoParaAdopcionGuardStrategy`, `EnProcesoAdopcionGuardStrategy`, `AdoptadoGuardStrategy`, `CerradoExitosoGuardStrategy` | `ANIMAL_TRANSITION_CONTEXT` |
| 4 | Mód. 2 — Hogares (Elegibilidad) | `ElegibilidadHogarStrategy` / `ElegibilidadHogarContext` | `EstadoActivoHogarStrategy`, `CupoDisponibleHogarStrategy`, `CompatibilidadEspecieHogarStrategy`, `CuarentenaHogarStrategy`, `CachorroHogarStrategy`, `PatioCerradoHogarStrategy` | `ELEGIBILIDAD_HOGAR_CONTEXT` |
| 5 | Mód. 2 — Hogares (Ranking) | `RankingHogarStrategy` / `RankingHogarContext` | `MayorCupoLibreRankingStrategy`, `MismaZonaRankingStrategy`, `PrioridadCuarentenaRankingStrategy` | `RANKING_HOGAR_CONTEXT` |
| 6 | Mód. 3 — Sanitario (Esterilización) | `EsterilizacionPolicyStrategy` / `EsterilizacionPolicyContext` *(reemplaza el `switch` en `alta-medica.rule.ts`)* | `EsterilizacionRealizadaStrategy`, `ExentoPorEdadStrategy`, `ExentoPorSaludStrategy` | `ESTERILIZACION_POLICY_CONTEXT` |
| 7 | Mód. 3 — Sanitario (Protocolo) | `ProtocoloEspecieStrategy` / `ProtocoloEspecieContext` *(excluye `Esterilizacion` de obligatorios no quirúrgicos)* | `ProtocoloPerroStrategy`, `ProtocoloGatoStrategy` | `PROTOCOLO_ESPECIE_CONTEXT` |
| 8 | Mód. 4 — Adopciones (Scoring) | `EvaluacionAdopcionProfileStrategy` / `PerfilEvaluacionAdopcionContext` *(compone `EvaluacionAdopcionContext` con 5 criterios y 2 reglas duras)* | **2 perfiles**: `PerfilEstandarAdopcionStrategy` (umbral `70`) y `PerfilAltaEnergiaAdopcionStrategy` (umbral `75`). **Criterios**: `ViviendaEstabilidad`, `Cerramiento`, `DisponibilidadTiempo`, `PresupuestoMensual`, `Convivencia`. **Reglas duras**: `CerramientoObligatorio`, `AptoConNinos` | `PERFIL_EVALUACION_CONTEXT` |
| 9 | Mód. 5 — Seguimiento (Alertas) | `AlertaBienestarStrategy` / `AlertaBienestarContext` | `AtrasoHitoAlertaStrategy` (`>7 d` `Alta`, `>21 d` `Critica`), `CalificacionDeficienteAlertaStrategy` (`Deficiente` `Alta`, `Critico` `Critica`), `DenunciaExternaAlertaStrategy` (`Critica`), `IncumplimientoEsterilizacionAlertaStrategy` (`Alta`); todas con `habilitar_revocatoria: true` al generar alerta (`RN-05`) | `ALERTA_BIENESTAR_CONTEXT` |
| 10 | Mód. 5 — Seguimiento (Calendario) | `CalendarioHitosStrategy` / `CalendarioHitosContext` *(fechas UTC `YYYY-MM-DD`)* | `CalendarioEstandarStrategy` (`Estandar30_90_180`: 30/90/180 d, tolerancia 7 d), `CalendarioIntensivoCachorroStrategy` (`IntensivoCachorro`: 15/60/120 d, tolerancia 5 d) | `CALENDARIO_HITOS_CONTEXT` |

> **Privacidad QR (`RNF-02`):** Adicionalmente, [`contrato-qr-proyeccion.ts`](../packages/domain/src/strategies/adopcion/contrato-qr-proyeccion.ts) define `proyectarContratoPublicoQr`, que proyecta únicamente `numero_contrato`, `codigo_unico_animal`, `estado_contrato`, `fecha_entrega_animal` y `verificado: true`, excluyendo `ci_documento`, `direccion_domicilio` y `telefono_contacto`.

### 6.2 Módulos REST y Endpoints Principales (`apps/api/src/`)

`AppModule` registra de forma global (`APP_FILTER` / `APP_GUARD`) **`DomainExceptionFilter`** (mapeo de errores de dominio y códigos PostgreSQL `23505`, `23514`, `23503`, `23001` y `55000` sin exponer *stack traces*), **`AuthGuard`** (tokens JWT `HS256` verificados con `timingSafeEqual`) y **`RolesGuard`** (*fail-closed*, delegado a `RBAC_CONTEXT` mediante `@RequireAction`). Los helpers compartidos de validación residen en `common/pipes/validation.helpers.ts`.

Únicamente **4 endpoints** llevan el decorador `@Public()`: `GET /api/health`, `POST /api/auth/login`, `POST /api/auth/register` y `GET /api/contratos/verificar/:hashQr`.

| Módulo NestJS | Endpoints (`prefijo /api`) | Autenticación / Autorización |
| :--- | :--- | :--- |
| `HealthController` | `GET /health` | `@Public()` (ping a PostgreSQL) |
| `AuthModule` | `POST /auth/login`, `POST /auth/register` · `GET /auth/me` | `login` y `register` (solo `PostulanteAdoptante`, `>= 21` años) son `@Public()`; `me` exige JWT |
| `UsuariosModule` | `GET /usuarios`, `POST /usuarios`, `PATCH /usuarios/:id/estado` | JWT + `@RequireAction(GESTIONAR_USUARIOS)` (solo `AdministradorRefugio`, sin `password_hash`, bloquea autodesactivación) |
| `CatalogosModule` | `GET/POST/PATCH /veterinarias`, `GET/POST/PATCH /protocolos-sanitarios` | JWT + `VER_CATALOGO_ANIMALES` (`GET`) / `GESTIONAR_CATALOGOS` (`POST`/`PATCH`) |
| `RescatesModule` | `POST /rescates`, `GET /rescates`, `PATCH /rescates/:id/estado` · `GET /animales`, `GET /animales/:id`, `PUT /animales/:id/ficha`, `POST /animales/:id/evaluacion-conductual`, `POST /animales/:id/transicion` | JWT + `@RequireAction` en **todos** los endpoints (`VER_CATALOGO_ANIMALES` en lectura; historial reducido para `PostulanteAdoptante`, `H-02`) |
| `HogaresModule` | `GET/POST /hogares`, `PATCH /hogares/:id/capacidad`, `GET /hogares/elegibles/:animalId` · `GET/POST /asignaciones-hogar`, `POST /asignaciones-hogar/:id/finalizar`, `GET/POST /asignaciones-hogar/:id/bitacora`, `POST /asignaciones-hogar/:id/relevo` · `GET /relevos`, `POST /relevos/:id/reasignar` | JWT + `@RequireAction`; PII enmascarada con `pii-mask.util.ts` sin `VER_DATOS_PERSONALES`; *ownership* para `VoluntarioHogarTemporal`; reasignación de relevo en TX ACID |
| `SanitarioModule` | `GET /animales/:id/protocolo-sanitario`, `POST /animales/:id/vacunas`, `POST /animales/:id/esterilizacion`, `POST /animales/:id/alta-medica`, `POST /animales/:id/alta-medica/revocar` | JWT + `@RequireAction` (`VER_CATALOGO_ANIMALES` en lectura, `H-02`; solo `MedicoVeterinarioAliado` en mutaciones clínicas) |
| `AdopcionesModule` | `POST/GET /solicitudes-adopcion`, `POST /solicitudes-adopcion/:id/{retirar,cuestionario,visita-domiciliaria,aprobar,contrato}` · `GET /contratos`, `GET /contratos/:id/pdf` · `GET /contratos/verificar/:hashQr` | JWT + `@RequireAction` (`LISTAR_SOLICITUDES_ADOPCION`, `H-02`; *ownership* y filtro propio para `PostulanteAdoptante`; PDF `1.4` real sin PII; verificación QR `@Public()`) |
| `SeguimientoModule` | `GET /seguimiento/contratos/:contratoId`, `POST /seguimiento/hitos/:hitoId/reporte`, `POST /seguimiento/hitos/verificar-atrasos`, `GET/POST /seguimiento/alertas`, `PATCH /seguimiento/alertas/:id/resolver`, `POST /seguimiento/verificar-esterilizaciones`, `GET/POST /seguimiento/revocatorias`, `POST /seguimiento/revocatorias/:id/ejecutar` | JWT + `@RequireAction` (4/4 estrategias de alerta conectadas; deduplicación sobre `Abierta`/`EnInvestigacion`/`EscaladaRevocatoria` y denuncia externa solo en `Vigente`, `OBS-03`; *ownership* en consulta; revocatorias sin PII) |
| `DashboardModule` | `GET /dashboard/kpis` | JWT + `@RequireAction` (roles operativos) |

> **Hardening Aplicado Post-Auditoría:** Se restringió `POST /api/seguimiento/hitos/:hitoId/reporte` exclusivamente a `REGISTRAR_SEGUIMIENTO` (impidiendo autocalificación y cierre automático por `PostulanteAdoptante`), se centralizó `optionalSafeUrl` en `common/pipes/validation.helpers.ts` (rechazando esquemas `javascript:`, `data:` y `vbscript:` en `AdopcionesService` y `SeguimientoService`) y se fijó `perfil_evaluacion` en `'Estandar'` cuando envía `PostulanteAdoptante`. El contrato completo de cada endpoint (payloads, query params y respuestas) está en [07-MODULOS-Y-API.md](07-MODULOS-Y-API.md).

---

## 7. Arquitectura del Frontend Web Implementado (`apps/web`, `@sgrh/web`)

### 7.1 Stack, Configuración, Headers HTTP y Resolución Offline
- **Framework:** Next.js `16.4.3` (App Router + Turbopack, `reactStrictMode: true`, `poweredByHeader: false`, `transpilePackages: ['@sgrh/domain']` en `apps/web/next.config.ts`).
- **Headers HTTP de Seguridad (`apps/web/next.config.ts`, `H-WEB-03`):** En `/:path*` aplica `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` y `Content-Security-Policy` (`default-src 'self'`, `script-src 'self' 'unsafe-inline' 'unsafe-eval'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: https: http:`, `font-src 'self' data:`, `connect-src` con `'self'` + `localhost:3001` + origen de `NEXT_PUBLIC_API_URL`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`). *(Nota: endurecer `'unsafe-eval'`/`http:` antes de despliegue productivo.)*
- **UI y Estilos:** React `19.2.4`, Tailwind CSS `4.3.3` vía `@tailwindcss/postcss` (`postcss.config.mjs`), `lucide-react 1.8.0`, `clsx 2.1.1`, `tailwind-merge 3.6.0` y `qrcode 1.5.4` (tipos propios en `src/types/qrcode.d.ts`). Favicon de marca en `src/app/icon.svg` (`200 image/svg+xml`, `H-WEB-14`).
- **Tokens CSS (`src/app/globals.css`):** Declarados con `@theme inline` (`--color-canvas: #F8FAFC`, `--color-surface: #FFFFFF`, `--color-border-soft: #E2E8F0`, `--color-brand: #0D9488`, `--color-brand-hover: #0F766E`, `--color-brand-soft: #CCFBF1`, `--color-warn: #F59E0B`, `--color-danger: #EF4444`), regla `cursor: pointer` para controles interactivos (`H-WEB-15`), `overflow-x: hidden` en `html, body`, clase utilitaria `.card-surface` y `@media (prefers-reduced-motion: reduce)`.
- **Compatibilidad Offline (`pnpm-lock.yaml`):** Se añadieron como `optionalDependencies` verificadas (con hashes `integrity` SHA-512 del store local, `cpu: [x64]`, `os: [win32]`) `@tailwindcss/oxide-win32-x64-msvc@4.3.3` y `@next/swc-win32-x64-msvc@16.4.3`, siguiendo el mismo esquema cross-platform que `lightningcss@1.32.0`. Esto permite ejecutar `pnpm install --offline --frozen-lockfile` (`EXIT 0`).

### 7.2 Componentes Compartidos, Cliente HTTP y Contexto de Sesión
- **`src/lib/api.ts`:** Constante `API_BASE_URL` (`NEXT_PUBLIC_API_URL` o `http://localhost:3001/api`), clase `ApiClientError(message, statusCode, code, details)`, gestión de token (`sgrh_scz_token` en `localStorage`), wrapper tipado `apiFetch<T>` (`cache: 'no-store'`, cabecera `Authorization: Bearer ...`, error de red interpolando `API_BASE_URL`), `isSafeHttpUrl` (solo `http:`/`https:`, `H-WEB-09`) y `downloadContratoPdf(contratoId, numeroContrato)` (con `try/catch` de red y parseo JSON de errores, `H-WEB-08`).
- **`src/lib/auth-context.tsx`:** `AuthProvider` y hook `useAuth()` que hidratan la sesión con `GET /api/auth/me` al montar la app, limpian el token ante error `401` y exponen `login`, `logout` y `refreshUser`.
- **`src/components/AppShell.tsx`:** Shell autenticado con sidebar fija `w-64` (`lg:pl-64` en escritorio), drawer móvil deslizable, buscador global (`router.push('/animales?q=...')`), badge del rol activo, menú `Cerrar sesión` y modal de ayuda rápida (`RN-01`..`RN-05`, `RNF-02`).
- **`src/components/NuevoRescateModal.tsx`:** Modal y formulario compartido de registro rápido de rescates (`H-WEB-07`), reutilizado por `/` (`page.tsx`) y `/animales` (`animales/page.tsx`).
- **`src/components/UiPrimitives.tsx`:** Primitivas reutilizables: `StatusBadge` (delegado a `resolveBadgeStyle`), `KpiCard`, `FeedbackBanner` (`role="alert"`), `LoadingState`, `EmptyState`, `Modal` (`role="dialog"`, `aria-modal="true"`, cierre con `Escape`, *scroll lock* y restauración de foco, `H-WEB-12`) y `ScoreGauge` (SVG circular `0–100 pts`).
- **`src/components/QrCodePreview.tsx`:** Renderiza localmente la imagen QR mediante `QRCode.toDataURL(...)` apuntando a `/verificar/<hashQr>` sin enviar el hash a servicios externos.
- **Estrategias UI (`src/lib/strategies/`):** `RoleNavigationContext` (`nav.strategies.ts`, con guardas de redirección cliente en `/hogares`, `/adopciones` y `/seguimiento`, `H-WEB-10`) y `statusBadgeRegistry` (`badge.strategies.ts`, **`45` claves**), ambos construidos sobre `StrategyRegistry` de `@sgrh/domain` (véase [06-PATRON-STRATEGY.md](06-PATRON-STRATEGY.md#5-estrategias-ui-en-appsweb-reutilizando-strategyregistry)).

### 7.3 Inventario de Rutas (`10` Páginas Estáticas + `/icon.svg` en `next build`)

| Ruta | Tipo | Layout | Endpoints API Consumidos |
| :--- | :--- | :--- | :--- |
| `/login` | Pública | `RootLayout` | `POST /auth/login`, `POST /auth/register` |
| `/verificar/[hashQr]` | Pública | `RootLayout` | `GET /contratos/verificar/:hashQr` |
| `/` | Protegida | `DashboardLayout` (`AppShell`) | `GET /dashboard/kpis`, `GET /animales`, `POST /rescates` |
| `/animales` | Protegida | `DashboardLayout` (`AppShell`) | `GET /animales`, `POST /rescates` |
| `/animales/[id]` | Protegida | `DashboardLayout` (`AppShell`) | `GET /animales/:id`, `PUT /animales/:id/ficha`, `POST /animales/:id/evaluacion-conductual`, `POST /animales/:id/transicion`, `GET /animales/:id/protocolo-sanitario`, `GET /veterinarias`, `POST /animales/:id/vacunas`, `POST /animales/:id/esterilizacion`, `POST /animales/:id/alta-medica`, `POST /animales/:id/alta-medica/revocar` |
| `/hogares` | Protegida | `DashboardLayout` (`AppShell`) | `GET/POST /hogares`, `PATCH /hogares/:id/capacidad`, `GET /hogares/elegibles/:animalId`, `GET /usuarios`, `GET /animales`, `GET/POST /asignaciones-hogar`, `POST /asignaciones-hogar/:id/{finalizar,relevo}`, `GET/POST /asignaciones-hogar/:id/bitacora`, `GET /relevos`, `POST /relevos/:id/reasignar` |
| `/adopciones` | Protegida | `DashboardLayout` (`AppShell`) | `GET /animales`, `GET/POST /solicitudes-adopcion`, `POST /solicitudes-adopcion/:id/{retirar,cuestionario,visita-domiciliaria,aprobar,contrato}`, `GET /contratos`, `GET /contratos/:id/pdf` |
| `/seguimiento` | Protegida | `DashboardLayout` (`AppShell`) | `GET /contratos`, `GET /seguimiento/contratos/:contratoId`, `POST /seguimiento/hitos/:hitoId/reporte`, `POST /seguimiento/hitos/verificar-atrasos`, `GET/POST /seguimiento/alertas`, `PATCH /seguimiento/alertas/:id/resolver`, `POST /seguimiento/verificar-esterilizaciones`, `GET/POST /seguimiento/revocatorias`, `POST /seguimiento/revocatorias/:id/ejecutar` |
| `/admin` | Protegida | `DashboardLayout` (`AppShell`) | `GET/POST/PATCH /veterinarias`, `GET/POST/PATCH /protocolos-sanitarios`, `GET/POST /usuarios`, `PATCH /usuarios/:id/estado` |
| `/_not-found` | Sistema | `RootLayout` | Generada automáticamente por Next.js App Router |
