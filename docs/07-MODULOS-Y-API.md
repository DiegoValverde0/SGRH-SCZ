# Catálogo Detallado de Módulos Backend y API REST — SGRH-SCZ

- **Framework:** NestJS `11.1.18` + Drizzle ORM `0.45.4` + PostgreSQL `15`
- **Prefijo Global:** `/api` (puerto por defecto `3001`, configurado vía `API_PORT`)
- **Seguridad Global (`AppModule`):** `DomainExceptionFilter` (`APP_FILTER`), `AuthGuard` (`APP_GUARD`) y `RolesGuard` (`APP_GUARD`, *fail-closed*).
- **Rutas Públicas (`@Public()`):** Únicamente **4** (`GET /api/health`, `POST /api/auth/login`, `POST /api/auth/register` y `GET /api/contratos/verificar/:hashQr`).
- **Documentos Relacionados:** [03-ARQUITECTURA-Y-BD.md](03-ARQUITECTURA-Y-BD.md) · [06-PATRON-STRATEGY.md](06-PATRON-STRATEGY.md) · [08-CASOS-DE-USO-E-HISTORIAS-USUARIO.md](08-CASOS-DE-USO-E-HISTORIAS-USUARIO.md)

---

## 1. Infraestructura Común y Manejo de Errores

### 1.1 `DomainExceptionFilter` (`apps/api/src/common/filters/domain-exception.filter.ts`)
Traduce errores de dominio y códigos SQLSTATE de PostgreSQL sin exponer *stack traces* ni consultas SQL:

| Origen | Código / Excepción | HTTP | `code` JSON |
| :--- | :--- | :---: | :--- |
| Dominio | `DomainValidationError` | `422` | `DOMAIN_VALIDATION_ERROR` *(incluye `details[]`)* |
| Dominio | `ConcurrencyConflictError` | `409` | `CONCURRENCY_CONFLICT` |
| Dominio | `InvalidStateTransitionError` | `409` | `INVALID_STATE_TRANSITION` |
| Dominio | `ForbiddenRoleError` | `403` | `FORBIDDEN_ROLE` |
| PostgreSQL | `23505` (Unique / índice parcial) | `409` | `UNIQUE_CONSTRAINT_VIOLATION` |
| PostgreSQL | `23514` (`CHECK` constraint) | `422` | `CHECK_CONSTRAINT_VIOLATION` |
| PostgreSQL | `23503` (Foreign key restrict) | `409` | `FOREIGN_KEY_VIOLATION` |
| PostgreSQL | `23001` / `55000` (Triggers `RNF-04` / `RF-03`) | `409` | `IMMUTABILITY_VIOLATION` |

### 1.2 Helpers de Validación y Utilidades Compartidas (`apps/api/src/common/`)
- **`pipes/validation.helpers.ts`:** Validación estricta sin dependencias externas: `ensureObject`, `requireString`, `optionalString`, `requireUuid`, `requireBoolean`, `optionalBoolean`, `requireIntegerInRange`, `requireNumberMin`, `requireEnum`, `optionalEnum`, `requireDate`, `optionalDate`, `requireDateOnly`, `optionalDateOnly` y `optionalSafeUrl` (bloquea esquemas `javascript:`, `data:` y `vbscript:`, permitiendo solo `http://` o `https://`).
- **`utils/code-generator.util.ts`:** `formatCorrelativo` y `generateUniqueCorrelativo` (reutilizado en `RescatesService`, `SanitarioService`, `AdopcionesService` y `SeguimientoService`).
- **`utils/pii-mask.util.ts`:** `maskCi`, `maskPhone` y `maskAddress` — centralizan el enmascaramiento PII en `HogaresService` y `AdopcionesService` (**cierre de `H-04`**, cero duplicación inline).
- **`utils/contract-pdf.util.ts`:** `buildContratoAdopcionPdf` — genera documentos **PDF 1.4 válidos** sin dependencias externas (fuentes Type1 Helvetica, tabla `xref` válida, hash SHA-256 y URL QR pública `/api/contratos/verificar/:hashQr`) sin incluir `ci_documento`, `direccion_domicilio` ni `telefono_contacto` (`RF-12`, `RNF-02`).

> **Cierre de Hallazgos de Auditoría (`H-02` y `H-04`):** Los 4 `GET` autenticados previamente sin `@RequireAction` explícito (`GET /api/animales`, `GET /api/animales/:id`, `GET /api/animales/:id/protocolo-sanitario` y `GET /api/solicitudes-adopcion`) ahora declaran `@RequireAction` explícito (`VER_CATALOGO_ANIMALES` / `LISTAR_SOLICITUDES_ADOPCION`), con proyección reducida del historial para `PostulanteAdoptante` (`H-02`). Los helpers de enmascaramiento PII, generación de correlativos y validación de URLs seguras quedaron centralizados sin duplicación (`H-04`).

### 1.3 `StrategiesModule` (`@Global()`, `apps/api/src/modules/strategies/`)
Exporta los **10 tokens `Symbol`** (`RBAC_CONTEXT`, `PRIORIDAD_RESCATE_CONTEXT`, `ANIMAL_TRANSITION_CONTEXT`, `ELEGIBILIDAD_HOGAR_CONTEXT`, `RANKING_HOGAR_CONTEXT`, `ESTERILIZACION_POLICY_CONTEXT`, `PROTOCOLO_ESPECIE_CONTEXT`, `PERFIL_EVALUACION_CONTEXT`, `ALERTA_BIENESTAR_CONTEXT`, `CALENDARIO_HITOS_CONTEXT`) instanciados mediante `useFactory` con los `createDefault*Context()` de `@sgrh/domain`.

### 1.4 `HealthController` (`apps/api/src/health/health.controller.ts`)
| Método y Ruta | Acceso | Respuesta `200` | Error `503` |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | `@Public()` | `{ status: 'ok', database: 'up', timestamp }` | `{ status: 'error', database: 'down', timestamp }` |

---

## 2. Módulo Transversal: Seguridad y Autenticación (`AuthModule`)

- **Carpeta:** `apps/api/src/modules/auth/`
- **Estrategia / Seguridad:** `RBAC_CONTEXT` (`RbacAuthorizationContext`) · `bcrypt.compare` (`$2b$`) · Tokens JWT `HS256` stateless con expiración de `8 h` (`28800 s`), verificación de firma mediante `crypto.timingSafeEqual` y exigencia de `AUTH_TOKEN_SECRET` en `NODE_ENV=production` (en dev/test usa `crypto.randomBytes(32)` por proceso si falta la variable).
- **Tabla tocada:** `usuario` (sin exponer jamás `password_hash`).

| Método y Ruta | Acceso | Payload / Query | Respuesta | Errores Clave |
| :--- | :--- | :--- | :--- | :--- |
| `POST /api/auth/login` | `@Public()` | `{ email, password }` | `200`: `{ access_token, token_type: 'Bearer', expires_in: 28800, user }` | `401` credenciales inválidas / usuario inactivo; `422` campos faltantes |
| `POST /api/auth/register` | `@Public()` | `{ nombre_completo, email, password (8..256), rol?, ci_documento, fecha_nacimiento (YYYY-MM-DD), ocupacion, direccion_domicilio, zona_ciudad, telefono_contacto? }` | `201`: `{ user, postulante }` (sin `password_hash`; fuerza `rol = PostulanteAdoptante` y `activo = true` en TX ACID) | `422` si envía otro `rol` (bloqueo de escalamiento), email inválido, fecha inválida o edad `< 21`; `409` email o CI duplicado |
| `GET /api/auth/me` | JWT válido | — | `200`: `{ id, nombre_completo, email, rol, activo }` | `401` sin token o expirado |

---

## 2.1 Módulo Transversal: Gestión de Usuarios (`UsuariosModule`)

- **Carpeta:** `apps/api/src/modules/usuarios/`
- **Autorización a nivel de clase:** `@RequireAction(AccionSistema.GESTIONAR_USUARIOS)` (exclusivo de **`AdministradorRefugio`**).
- **Seguridad:** Todas las consultas y mutaciones proyectan `USER_SAFE_COLUMNS` (jamás exponen `password_hash`) e impiden la autodesactivación del administrador autenticado (`422`).
- **Tabla tocada:** `usuario`.

| Método y Ruta | Autorización | Payload / Query | Comportamiento y Respuesta |
| :--- | :--- | :--- | :--- |
| `GET /api/usuarios` | `GESTIONAR_USUARIOS` | `?rol&activo` | `200`: Lista usuarios ordenados por `creado_en` descendente sin `password_hash`. |
| `POST /api/usuarios` | `GESTIONAR_USUARIOS` | `{ nombre_completo, email, password (8..256), rol, activo? }` | `201`: Crea usuario con `bcrypt` (cost `10`) y devuelve proyección segura. `409` si email duplicado; `422` si datos inválidos. |
| `PATCH /api/usuarios/:id/estado` | `GESTIONAR_USUARIOS` | `{ activo (boolean) }` | `200`: Activa o desactiva la cuenta. `422` si `actor.id === id && !activo`; `404` si no existe. |

---

## 2.2 Módulo Transversal: Catálogos Operativos (`CatalogosModule`)

- **Carpeta:** `apps/api/src/modules/catalogos/`
- **Controladores:** `VeterinariasController` (`/veterinarias`) y `ProtocolosSanitariosController` (`/protocolos-sanitarios`).
- **Tablas tocadas:** `veterinaria_aliada`, `protocolo_sanitario_especie`.

| Método y Ruta | Autorización (`@RequireAction`) | Payload / Query | Comportamiento y Respuesta |
| :--- | :--- | :--- | :--- |
| `GET /api/veterinarias` | `VER_CATALOGO_ANIMALES` | `?convenio_activo` | `200`: Lista clínicas aliadas ordenadas por `nombre_clinica`. |
| `POST /api/veterinarias` | `GESTIONAR_CATALOGOS` | `{ nombre_clinica, nit_registro, direccion, telefono_emergencia, convenio_activo? }` | `201`: Registra clínica aliada (`409` si `nit_registro` duplicado). |
| `PATCH /api/veterinarias/:id` | `GESTIONAR_CATALOGOS` | `{ nombre_clinica?, nit_registro?, direccion?, telefono_emergencia?, convenio_activo? }` | `200`: Actualiza campos enviados (`422` si cuerpo vacío; `404` si no existe). |
| `GET /api/protocolos-sanitarios` | `VER_CATALOGO_ANIMALES` | `?especie` | `200`: Lista requisitos ordenados por `especie` y `orden_secuencia`. |
| `POST /api/protocolos-sanitarios` | `GESTIONAR_CATALOGOS` | `{ especie, nombre_requisito, tipo_requisito, edad_minima_meses?, es_obligatorio_adopcion?, orden_secuencia }` | `201`: Crea requisito sanitario (`edad_minima_meses` `0..360`, `orden_secuencia` `1..1000`). |
| `PATCH /api/protocolos-sanitarios/:id` | `GESTIONAR_CATALOGOS` | `{ especie?, nombre_requisito?, tipo_requisito?, edad_minima_meses?, es_obligatorio_adopcion?, orden_secuencia? }` | `200`: Actualiza campos enviados (`422` si cuerpo vacío; `404` si no existe). |

---

## 3. Módulo 1: Rescate, Identificación y Trazabilidad (`RescatesModule`)

- **Carpeta:** `apps/api/src/modules/rescates/`
- **Estrategias usadas:** `PRIORIDAD_RESCATE_CONTEXT` (SLA, nivel de prioridad, cuarentena inmediata), `ANIMAL_TRANSITION_CONTEXT` (FSM + 6 guardas concretas) y FSM de soporte `assertTransicionReporteRescate` ([`soporte.fsm.ts`](../packages/domain/src/fsm/soporte.fsm.ts)).
- **Tablas tocadas:** `reporte_rescate`, `animal_rescatado`, `ficha_identificacion`, `evaluacion_conductual`, `historial_estado_animal` (**solo `INSERT`**, `append-only` `RF-03`).
- **Reglas de protección:** No existen endpoints `PATCH`/`DELETE` sobre `historial_estado_animal` ni `DELETE` sobre `animal_rescatado` (`RNF-04`). Se excluyen registros con `eliminado_en IS NOT NULL`.

| Método y Ruta | Autorización (`@RequireAction`) | Payload / Query | Comportamiento y Respuesta |
| :--- | :--- | :--- | :--- |
| `POST /api/rescates` | `CREAR_RESCATE` | `{ zona_ubicacion, descripcion_situacion, urgencia, latitud?, longitud?, foto_inicial_url?, nombre_temporal, especie, raza_mestizaje, sexo, edad_estimada_meses, tamano }` | `201`: Evalúa prioridad (`PrioridadRescateContext`), genera correlativos `REP-YYYY-NNNNNN` y `SCZ-YYYY-NNNNNN`, crea animal en `EnCuarentena` e inserta **2 registros** `append-only` en historial (`null -> Reportado`, `Reportado -> EnCuarentena`). Retorna `{ reporte, animal, prioridad }`. |
| `GET /api/rescates` | `CREAR_RESCATE` \| `ASIGNAR_HOGAR_TEMPORAL` | `?urgencia&estado_reporte` | `200`: Lista reportes de rescate filtrados. |
| `PATCH /api/rescates/:id/estado` | `CREAR_RESCATE` | `{ estado_reporte }` | `200`: Valida transición con `assertTransicionReporteRescate` (`Pendiente -> EnAtencion -> Rescatado/CerradoSinHallazgo/Cancelado`) y actualiza con concurrencia optimista (`WHERE estado_reporte = actual`). `409` ante transición inválida desde estado terminal o conflicto concurrente. |
| `GET /api/animales` | `VER_CATALOGO_ANIMALES` | `?especie&estado_actual` | `200`: Lista animales activos (no eliminados lógicamente). (**Cierra `H-02`**). |
| `GET /api/animales/:id` | `VER_CATALOGO_ANIMALES` | — | `200`: Expediente con `ficha_identificacion`, última `evaluacion_conductual` e `historial_estado_animal`. Para `PostulanteAdoptante` devuelve proyección reducida del historial (`id`, `animal_id`, `estado_anterior`, `estado_nuevo`, `fecha_cambio` — sin `motivo_cambio` ni `usuario_responsable_id`). (**Cierra `H-02`**). |
| `PUT /api/animales/:id/ficha` | `CREAR_RESCATE` \| `REGISTRAR_VACUNA` | `{ color_pelaje, senas_particulares, foto_principal_url, peso_ingreso_kg?, numero_microchip?, observaciones_fisicas? }` | `200`: Upsert de `ficha_identificacion` (microchip único nullable; URL validada). |
| `POST /api/animales/:id/evaluacion-conductual` | `CREAR_RESCATE` \| `EVALUAR_SOLICITUD` | `{ nivel_energia (1..5), apto_con_perros, apto_con_gatos, apto_con_ninos, requiere_patio_cerrado, observaciones_conducta? }` | `201`: Registra nueva evaluación conductual (admite reevaluaciones históricas). |
| `POST /api/animales/:id/transicion` | `CREAR_RESCATE` \| `ABRIR_REVOCATORIA` | `{ estado_nuevo, motivo_cambio, version_esperada? }` | `200`: Carga guardas reales desde BD, ejecuta `animalTransitionContext.assertTransition`, actualiza estado con bloqueo optimista (`version + 1`) e inserta en `historial_estado_animal`. `409` por transición inválida o conflicto de versión; `422` por guardas incumplidas (`RF-02`, `RN-01`, `RN-04`, `RF-15`). |

---

## 4. Módulo 2: Red de Hogares Temporales y Relevo (`HogaresModule`)

- **Carpeta:** `apps/api/src/modules/hogares/`
- **Estrategias usadas:** `RBAC_CONTEXT`, `ELEGIBILIDAD_HOGAR_CONTEXT` (6 criterios) y `RANKING_HOGAR_CONTEXT` (`MayorCupoLibre`, `MismaZona`, `PrioridadCuarentena`).
- **Tablas tocadas:** `voluntario_hogar_paso`, `capacidad_hogar`, `asignacion_hogar_temporal`, `bitacora_cuidado_hogar`, `solicitud_relevo_hogar`.
- **Seguridad:** Enmascara `ci_documento` y `telefono_contacto` mediante `maskCi`/`maskPhone` (`pii-mask.util.ts`) si el rol no tiene `VER_DATOS_PERSONALES` (`RNF-02`). Aplica verificación de *ownership* para `VoluntarioHogarTemporal` en asignaciones, bitácora y relevos.
- **Controladores:** `HogaresController` (`/hogares`), `AsignacionesHogarController` (`/asignaciones-hogar`) y `RelevosController` (`/relevos`).

| Método y Ruta | Autorización (`@RequireAction`) | Payload / Query | Comportamiento y Respuesta |
| :--- | :--- | :--- | :--- |
| `GET /api/hogares` | `ASIGNAR_HOGAR_TEMPORAL` \| `VER_DATOS_PERSONALES` | `?soloConCupoLibre&aceptaCuarentena&especie&estrategiaRanking` | `200`: Lista hogares con capacidad y PII enmascarada según RBAC. |
| `POST /api/hogares` | `ASIGNAR_HOGAR_TEMPORAL` | `{ usuario_id, ci_documento, telefono_contacto, zona_domicilio, tipo_vivienda, tiene_patio_cerrado, estado_habilitacion?, capacidad_maxima_total (1..100), acepta_perros?, acepta_gatos?, acepta_cuarentena?, acepta_cachorros? }` | `201`: Exige usuario activo con rol `VoluntarioHogarTemporal`. Inserta `voluntario_hogar_paso` y `capacidad_hogar` (`version = 1`, `cupos_ocupados_actuales = 0`) en TX ACID. |
| `PATCH /api/hogares/:id/capacidad` | `ASIGNAR_HOGAR_TEMPORAL` | `{ capacidad_maxima_total?, acepta_perros?, acepta_gatos?, acepta_cuarentena?, acepta_cachorros?, estado_habilitacion?, version_esperada? }` | `200`: TX ACID con bloqueo optimista (`version + 1`); impide reducir `capacidad_maxima_total` por debajo de `cupos_ocupados_actuales` (`422`) o conflicto de versión (`409`). |
| `GET /api/hogares/elegibles/:animalId` | `ASIGNAR_HOGAR_TEMPORAL` | `?estrategiaRanking` (`MayorCupoLibre` \| `MismaZona` \| `PrioridadCuarentena`) | `200`: Filtra con `elegibilidadContext.filtrarElegibles` y ordena con `rankingContext.ordenar` (usando `zona_rescate`). |
| `GET /api/asignaciones-hogar` | `ASIGNAR_HOGAR_TEMPORAL` \| `REGISTRAR_BITACORA_HOGAR` | `?animal_id&estado_asignacion` | `200`: Lista asignaciones (filtradas al propio usuario si el rol es `VoluntarioHogarTemporal`). |
| `POST /api/asignaciones-hogar` | `ASIGNAR_HOGAR_TEMPORAL` | `{ animal_id, voluntario_hogar_id, fecha_fin_estimada?, notas_entrega?, version_esperada? }` | `201`: Valida elegibilidad (`assertElegible`) y ejecuta en TX ACID `UPDATE capacidad_hogar SET cupos_ocupados_actuales + 1, version + 1 WHERE version = ... AND cupos < max` + `INSERT asignacion_hogar_temporal (Activa)`. Retorna **`409 ConcurrencyConflictError`** si compiten por el último cupo (`CP-02`). |
| `POST /api/asignaciones-hogar/:id/finalizar` | `ASIGNAR_HOGAR_TEMPORAL` | — | `200`: Marca asignación `Finalizada` (`fecha_fin_real`) y decrementa atómicamente `cupos_ocupados_actuales` (`version + 1`). |
| `GET /api/asignaciones-hogar/:id/bitacora` | `ASIGNAR_HOGAR_TEMPORAL` \| `REGISTRAR_BITACORA_HOGAR` | — | `200`: Lista entradas de bitácora en orden descendente con *ownership* para `VoluntarioHogarTemporal`. |
| `POST /api/asignaciones-hogar/:id/bitacora` | `REGISTRAR_BITACORA_HOGAR` | `{ estado_animo, apetito, observacion_diaria, evidencia_foto_url? }` | `201`: *Ownership* estricto para `VoluntarioHogarTemporal`; URL validada. |
| `POST /api/asignaciones-hogar/:id/relevo` | `SOLICITAR_RELEVO_HOGAR` | `{ fecha_limite_relevo, motivo_relevo, detalle_motivo }` | `201`: *Ownership* estricto; exige asignación en estado `Activa`. |
| `GET /api/relevos` | `ASIGNAR_HOGAR_TEMPORAL` \| `SOLICITAR_RELEVO_HOGAR` | `?estado_solicitud` | `200`: Lista solicitudes de relevo (filtradas al propio usuario si el rol es `VoluntarioHogarTemporal`). |
| `POST /api/relevos/:id/reasignar` | `ASIGNAR_HOGAR_TEMPORAL` | `{ nuevo_voluntario_hogar_id, fecha_fin_estimada?, notas_entrega?, version_esperada? }` | `200`: TX ACID con bloqueo optimista: valida relevo `Pendiente`/`EnBusqueda`, asignación previa `Activa`, hogar destino elegible y distinto, incrementa cupo destino (`version + 1`), marca asignación previa `Relevada`, decrementa cupo anterior, crea nueva asignación `Activa` y marca relevo `Reasignado`. Retorna `{ relevo, asignacion_anterior, nueva_asignacion, capacidad_anterior, capacidad_nueva }`. |

---

## 5. Módulo 3: Protocolo Sanitario, Esterilización y Alta Médica (`SanitarioModule`)

- **Carpeta:** `apps/api/src/modules/sanitario/`
- **Estrategias usadas:** `ESTERILIZACION_POLICY_CONTEXT` (`Realizada`, `ExentoPorEdad`, `ExentoPorSalud`) y `PROTOCOLO_ESPECIE_CONTEXT` (`Perro`, `Gato`).
- **Tablas tocadas:** `protocolo_sanitario_especie`, `veterinaria_aliada`, `aplicacion_vacuna_tratamiento`, `registro_esterilizacion`, `alta_medica_adopcion`, `animal_rescatado`, `historial_estado_animal`.
- **Regla clave (`RF-09`):** Toda mutación clínica está restringida exclusivamente al rol **`MedicoVeterinarioAliado`** (cualquier otro rol recibe `403 Forbidden`, `CP-05`).

| Método y Ruta | Autorización (`@RequireAction`) | Payload | Comportamiento y Respuesta |
| :--- | :--- | :--- | :--- |
| `GET /api/animales/:id/protocolo-sanitario` | `VER_CATALOGO_ANIMALES` | — | `200`: Lista requisitos aplicables y obligatorios no quirúrgicos (`Esterilizacion` excluida de vacunas obligatorias), cruzados con dosis aplicadas, esterilización y alta médica. (**Cierra `H-02`**). |
| `POST /api/animales/:id/vacunas` | `REGISTRAR_VACUNA` | `{ protocolo_id, veterinaria_id, fecha_aplicacion, fecha_proxima_dosis?, lote_producto?, observaciones? }` | `201`: Valida coincidencia de `especie` entre animal y protocolo, inserta en `aplicacion_vacuna_tratamiento`. |
| `POST /api/animales/:id/esterilizacion` | `REGISTRAR_ESTERILIZACION` | `{ veterinaria_id, estado_procedimiento, fecha_cirugia?, motivo_exencion_temporal?, fecha_compromiso_diferido? }` | `201`: Valida consistencia con `esterilizacionContext.validate` (cachorro `< 4` meses para `ExentoPorEdad`, motivo + fecha compromiso para exenciones, `fecha_cirugia` para `Realizada`); upsert. |
| `POST /api/animales/:id/alta-medica` | `EMITIR_ALTA_MEDICA` | `{ observaciones_finales? }` | `201`: Ejecuta `validarEmisionAltaMedica(..., esterilizacionContext)` (`RN-01`). Sin vacunas o sin esterilización/exención válida → **`422`** dejando el animal en `EnTratamiento` (`CP-01`). Si aprueba: emite `CERT-YYYY-NNNNNN`, pasa animal a `ListoParaAdopcion` (`version + 1`) e inserta en historial. |
| `POST /api/animales/:id/alta-medica/revocar` | `REVOCAR_ALTA_MEDICA` | `{ observaciones_finales? }` | `200`: Marca `alta_medica_adopcion.vigente = false`. |

---

## 6. Módulo 4: Proceso de Adopción, Scoring y Contrato QR (`AdopcionesModule`)

- **Carpeta:** `apps/api/src/modules/adopciones/`
- **Estrategias usadas:** `RBAC_CONTEXT`, `PERFIL_EVALUACION_CONTEXT` (`Estandar`, `AltaEnergia`), `CALENDARIO_HITOS_CONTEXT` (`Estandar30_90_180`, `IntensivoCachorro`) y proyección pública `proyectarContratoPublicoQr` (`RNF-02`).
- **Tablas tocadas:** `postulante_adoptante`, `solicitud_adopcion`, `cuestionario_evaluacion`, `visita_domiciliaria_previa`, `contrato_adopcion_responsable`, `asignacion_hogar_temporal`, `capacidad_hogar`, `calendario_seguimiento`, `animal_rescatado`, `historial_estado_animal`.
- **Hardening aplicado (`DEF-05`):** URLs validadas con `optionalSafeUrl`; `PostulanteAdoptante` siempre se evalúa bajo perfil `'Estandar'`; PII enmascarada sin `VER_DATOS_PERSONALES`.

| Método y Ruta | Autorización | Payload / Query | Comportamiento y Respuesta |
| :--- | :--- | :--- | :--- |
| `POST /api/solicitudes-adopcion` | `CREAR_SOLICITUD_ADOPCION` \| `EVALUAR_SOLICITUD` | `{ animal_id, postulante_id? }` | `201`: Animal debe estar en `ListoParaAdopcion`. Si es `PostulanteAdoptante`, usa su propio `usuario_id`. Genera `SOL-YYYY-NNNNNN` (`Recibida`). |
| `GET /api/solicitudes-adopcion` | `LISTAR_SOLICITUDES_ADOPCION` | `?animal_id&estado_solicitud` | `200`: Excluye `MedicoVeterinarioAliado` y `VoluntarioHogarTemporal` (`403`). Postulantes solo ven sus propias solicitudes; PII enmascarada con `pii-mask.util.ts` sin `VER_DATOS_PERSONALES`. (**Cierra `H-02`**). |
| `POST /api/solicitudes-adopcion/:id/retirar` | `RETIRAR_SOLICITUD_PROPIA` | `{ motivo? }` | `200`: *Ownership* estricto para `PostulanteAdoptante`. Transiciona con `assertTransicionSolicitud(..., Retirada)` y bloqueo optimista (`version + 1`). |
| `POST /api/solicitudes-adopcion/:id/cuestionario` | `ENVIAR_CUESTIONARIO_PROPIO` \| `EVALUAR_SOLICITUD` | `{ tipo_vivienda, es_vivienda_propia, autorizacion_arrendador?, tiene_cerramiento, hay_ninos_menores, otras_mascotas_detalle?, horas_solo_al_dia (0..24), presupuesto_mensual_estimado (>=0), perfil_evaluacion? }` | `200`: Calcula scoring ponderado + reglas duras (`RN-03`). Incompatibilidad dura o puntaje bajo el umbral → `Rechazada` (`CP-03`). Retorna `{ solicitud, cuestionario, evaluacion }` con `desglose_puntaje`. |
| `POST /api/solicitudes-adopcion/:id/visita-domiciliaria` | `REGISTRAR_VISITA_DOMICILIARIA` | `{ resultado_visita, fecha_programada, fecha_realizada?, hallazgos_entorno?, evidencia_fotografica_url? }` | `200`: Upsert `visita_domiciliaria_previa`, mueve solicitud a `VisitaProgramada` y asigna `evaluador_usuario_id`. |
| `POST /api/solicitudes-adopcion/:id/aprobar` | `APROBAR_SOLICITUD` | — | `200`: Exige visita `Aprobada` (`RF-11`). TX ACID: bloquea animal (`ListoParaAdopcion` + `version`), pasa animal a `EnProcesoAdopcion`, aprueba #1 y cancela las demás activas como `CanceladaPorAdopcion` (`RN-04`, `CP-04`). |
| `POST /api/solicitudes-adopcion/:id/contrato` | `GENERAR_CONTRATO` | `{ fecha_firma?, fecha_entrega_animal?, clausulas_especiales?, documento_pdf_url?, tipo_calendario? }` | `201`: Exige `Aprobada`. Crea `CTR-YYYY-NNNNNN` con `hash_verificacion_qr` SHA-256, pasa solicitud a `ContratoFirmado`, animal a `Adoptado` (+ historial), libera cupo activo de hogar temporal y genera los **3 hitos** automáticos en `calendario_seguimiento` (`RF-13`). |
| `GET /api/contratos` | `EVALUAR_SOLICITUD` \| `GENERAR_CONTRATO` \| `REGISTRAR_SEGUIMIENTO` \| `CREAR_SOLICITUD_ADOPCION` | `?estado_contrato` | `200`: Lista contratos activos (`eliminado_en IS NULL`). `PostulanteAdoptante` solo ve los propios; PII enmascarada con `pii-mask.util.ts` sin `VER_DATOS_PERSONALES`. |
| `GET /api/contratos/:id/pdf` | `EVALUAR_SOLICITUD` \| `GENERAR_CONTRATO` \| `REGISTRAR_SEGUIMIENTO` \| `CREAR_SOLICITUD_ADOPCION` | — | `200`: *Ownership* para `PostulanteAdoptante` (`403` si ajeno). Devuelve `StreamableFile` con PDF 1.4 real (`buildContratoAdopcionPdf`, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="contrato-<safe>.pdf"`, `X-Content-Type-Options: nosniff`), hash SHA-256 y URL QR pública sin PII (`RF-12`, `RNF-02`). |
| `GET /api/contratos/verificar/:hashQr` | `@Public()` | — | `200`: Retorna **solo** `ContratoVerificacionPublicaDTO`: `{ numero_contrato, codigo_unico_animal, estado_contrato, fecha_entrega_animal, verificado: true }` (**0 PII**, `RNF-02`, `CP-08`). |

---

## 7. Módulo 5: Seguimiento Post-Adopción, Alertas y Revocatoria (`SeguimientoModule`)

- **Carpeta:** `apps/api/src/modules/seguimiento/`
- **Estrategias usadas:** `ALERTA_BIENESTAR_CONTEXT` (4 orígenes **todos conectados a endpoints HTTP reales** con `habilitar_revocatoria: true`, `RN-05`) y FSM de soporte `assertTransicionAlertaBienestar` ([`soporte.fsm.ts`](../packages/domain/src/fsm/soporte.fsm.ts)).
- **Tablas tocadas:** `calendario_seguimiento`, `reporte_visita_post_adopcion`, `alerta_riesgo_bienestar`, `expediente_revocatoria_rescate`, `contrato_adopcion_responsable`, `alta_medica_adopcion`, `animal_rescatado`, `historial_estado_animal`.
- **Hardening aplicado (`DEF-05`, `OBS-03`, `H-WEB-06`):** `POST /api/seguimiento/hitos/:hitoId/reporte` quedó restringido exclusivamente a `REGISTRAR_SEGUIMIENTO` (bloqueando autocalificación por `PostulanteAdoptante`); URLs validadas con `optionalSafeUrl`; `verificarAtrasosHitos` y `verificarEsterilizaciones` deduplican sobre `['Abierta', 'EnInvestigacion', 'EscaladaRevocatoria']`; `crearAlertaDenunciaExterna` exige contrato `Vigente` (`422` si no); y `GET /api/seguimiento/revocatorias` lista expedientes persistidos sin PII.

| Método y Ruta | Autorización (`@RequireAction`) | Payload / Query | Comportamiento y Respuesta |
| :--- | :--- | :--- | :--- |
| `GET /api/seguimiento/contratos/:contratoId` | `REGISTRAR_SEGUIMIENTO` \| `CARGAR_EVIDENCIA_SEGUIMIENTO` | — | `200`: *Ownership* para `PostulanteAdoptante`. Devuelve contrato, 3 hitos ordenados, reportes y alertas. |
| `POST /api/seguimiento/hitos/:hitoId/reporte` | `REGISTRAR_SEGUIMIENTO` | `{ fecha_ejecucion?, condicion_fisica, estado_entorno, carnet_vacunas_al_dia, calificacion_general, observaciones, evidencia_url? }` | `201`: Registra reporte, actualiza hito (`Cumplido` o `Incumplido` si `Critico`). Si `Deficiente`/`Critico`, crea `alerta_riesgo_bienestar` (`Alta`/`Critica`, `habilitar_revocatoria: true`). Si hay 3 hitos `Cumplido` y 0 alertas abiertas, cierra contrato (`FinalizadoExitoso`) y animal (`CerradoExitoso`). |
| `POST /api/seguimiento/hitos/verificar-atrasos` | `REGISTRAR_SEGUIMIENTO` | `{ fecha_referencia? }` | `200`: Evalúa hitos `Pendiente` vencidos usando `AtrasoHitoAlertaStrategy` (`>7 d` `Alta`, `>21 d` `Critica`), marca `Atrasado` y genera alerta si no existe una en `Abierta`/`EnInvestigacion`/`EscaladaRevocatoria` de `AtrasoHito` (`CP-09`, `OBS-03`). Retorna `{ fecha_referencia, hitos_marcados_atrasados, alertas_creadas_count, alertas_creadas }`. |
| `GET /api/seguimiento/alertas` | `REGISTRAR_SEGUIMIENTO` | `?estado_alerta&severidad&contrato_id` | `200`: Lista alertas filtradas con datos del contrato y animal. |
| `POST /api/seguimiento/alertas` | `REGISTRAR_SEGUIMIENTO` | `{ contrato_id, descripcion_externa }` | `201`: Exige contrato `Vigente` (`422` en otros estados, `OBS-03`). Ejecuta `DenunciaExternaAlertaStrategy` creando alerta `Abierta` de severidad `Critica` con `{ alerta, habilitar_revocatoria: true }`. |
| `PATCH /api/seguimiento/alertas/:id/resolver` | `REGISTRAR_SEGUIMIENTO` | `{ estado_alerta, resolucion_tomada? }` | `200`: Valida transición con `assertTransicionAlertaBienestar` (bloquea salir de `Resuelta`/`EscaladaRevocatoria` con `409`). Exige `resolucion_tomada` si `estado_alerta === Resuelta` (`422`). |
| `POST /api/seguimiento/verificar-esterilizaciones` | `REGISTRAR_SEGUIMIENTO` | `{ fecha_referencia? }` | `200`: Evalúa compromisos diferidos vencidos (`ExentoPorEdad`/`ExentoPorSalud`) en contratos `Vigente` usando `IncumplimientoEsterilizacionAlertaStrategy` (`Alta`, `habilitar_revocatoria: true`); idempotente sobre `Abierta`/`EnInvestigacion`/`EscaladaRevocatoria` (`OBS-03`). Retorna `{ fecha_referencia, compromisos_vencidos, alertas_creadas_count, alertas_creadas }`. |
| `GET /api/seguimiento/revocatorias` | `REGISTRAR_SEGUIMIENTO` | `?estado_expediente&causal_revocatoria&contrato_id` | `200`: Lista `RevocatoriaListadoDTO[]` (sin PII de adoptante) excluyendo contratos con borrado lógico, ordenado por `fecha_apertura DESC, creado_en DESC`. Verificado: `Admin 200` (`count: 1`), `Evaluador 200`, `Voluntario 403`, `Postulante 403` (`H-WEB-06`). |
| `POST /api/seguimiento/revocatorias` | `ABRIR_REVOCATORIA` | `{ contrato_id, alerta_origen_id, causal_revocatoria }` | `201`: Crea `EXP-YYYY-NNNNNN` y escala alerta a `EscaladaRevocatoria`. |
| `POST /api/seguimiento/revocatorias/:id/ejecutar` | `ABRIR_REVOCATORIA` | `{ fecha_ejecucion_recuperacion?, acta_recuperacion_url? }` | `200`: TX ACID: expediente → `Ejecutada`, contrato → `Revocado`, `alta_medica_adopcion.vigente = false`, animal `Adoptado -> EnTratamiento` (`version + 1`) + historial `append-only` (`RF-15`). |

---

## 8. Módulo Dashboard Gerencial (`DashboardModule`)

- **Carpeta:** `apps/api/src/modules/dashboard/`

| Método y Ruta | Autorización (`@RequireAction`) | Respuesta `200` (`DashboardKpisDTO`) |
| :--- | :--- | :--- |
| `GET /api/dashboard/kpis` | `CREAR_RESCATE` \| `ASIGNAR_HOGAR_TEMPORAL` \| `EVALUAR_SOLICITUD` \| `REGISTRAR_SEGUIMIENTO` | `{ total_animales, animales_por_estado, cupos_hogares_ocupados, capacidad_hogares_total, cumplimiento_seguimiento_pct, alertas_abiertas_alta_critica }` (solo animales no eliminados y hogares `Activo`). |

---

## 9. Matriz de Consumo API → Vistas de `apps/web`

| Módulo Backend | Endpoint(s) | Vista / Componente Frontend (`apps/web/src/`) | Notas de Integración |
| :--- | :--- | :--- | :--- |
| `HealthController` | `GET /api/health` | *(Verificación operacional CLI / monitoreo)* | No invocado por vistas UI. |
| `AuthModule` | `POST /api/auth/login`, `POST /api/auth/register` | [`app/login/page.tsx`](../apps/web/src/app/login/page.tsx) · [`lib/auth-context.tsx`](../apps/web/src/lib/auth-context.tsx) | Guarda JWT en `localStorage` (`sgrh_scz_token`, ver `H-WEB-02`). |
| `AuthModule` | `GET /api/auth/me` | [`lib/auth-context.tsx`](../apps/web/src/lib/auth-context.tsx) (`DashboardLayout`) | Hidrata usuario y rol al recargar la app. |
| `UsuariosModule` | `GET /api/usuarios`, `POST /api/usuarios`, `PATCH /api/usuarios/:id/estado` | [`app/(dashboard)/admin/page.tsx`](../apps/web/src/app/%28dashboard%29/admin/page.tsx) (tab `Usuarios`) · [`app/(dashboard)/hogares/page.tsx`](../apps/web/src/app/%28dashboard%29/hogares/page.tsx) (selector al crear hogar si `canManageUsers`) | `Coordinador` no dispara `GET /usuarios` al crear hogar; usa input UUID manual. |
| `CatalogosModule` | `GET/POST/PATCH /api/veterinarias`, `GET/POST/PATCH /api/protocolos-sanitarios` | [`app/(dashboard)/admin/page.tsx`](../apps/web/src/app/%28dashboard%29/admin/page.tsx) · [`app/(dashboard)/animales/[id]/page.tsx`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) (`GET /veterinarias` solo si `canOperateClinical`) | Lectura permitida a 6 roles; creación/edición solo `Admin`/`Coord`. |
| `RescatesModule` | `POST /api/rescates` | [`app/(dashboard)/page.tsx`](../apps/web/src/app/%28dashboard%29/page.tsx) · [`app/(dashboard)/animales/page.tsx`](../apps/web/src/app/%28dashboard%29/animales/page.tsx) | Modal compartido [`components/NuevoRescateModal.tsx`](../apps/web/src/components/NuevoRescateModal.tsx) (`H-WEB-07` cerrado). |
| `RescatesModule` | `GET /api/rescates`, `PATCH /api/rescates/:id/estado` | *(API disponible; aún sin vista dedicada en `apps/web`)* | Pendiente si se añade pestaña de reportes previos al ingreso. |
| `RescatesModule` | `GET /api/animales`, `GET /api/animales/:id`, `PUT .../ficha`, `POST .../evaluacion-conductual`, `POST .../transicion` | [`app/(dashboard)/page.tsx`](../apps/web/src/app/%28dashboard%29/page.tsx) · [`app/(dashboard)/animales/page.tsx`](../apps/web/src/app/%28dashboard%29/animales/page.tsx) · [`app/(dashboard)/animales/[id]/page.tsx`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) · [`hogares/page.tsx`](../apps/web/src/app/%28dashboard%29/hogares/page.tsx) · [`adopciones/page.tsx`](../apps/web/src/app/%28dashboard%29/adopciones/page.tsx) | `animales/[id]` oculta `motivo_cambio` para `PostulanteAdoptante` (alineado a `H-02`). |
| `HogaresModule` | `GET/POST /api/hogares`, `PATCH /api/hogares/:id/capacidad`, `GET /api/hogares/elegibles/:animalId`, `GET/POST /api/asignaciones-hogar`, `POST .../finalizar`, `GET/POST .../bitacora`, `POST .../relevo`, `GET /api/relevos`, `POST /api/relevos/:id/reasignar` | [`app/(dashboard)/hogares/page.tsx`](../apps/web/src/app/%28dashboard%29/hogares/page.tsx) (tabs `Red de Hogares`, `Asignaciones y Bitácora`, `Relevos`) | 100 % de endpoints de hogares cubiertos por la vista; usa `version_esperada` para bloqueo optimista. |
| `SanitarioModule` | `GET /api/animales/:id/protocolo-sanitario`, `POST .../vacunas`, `POST .../esterilizacion`, `POST .../alta-medica`, `POST .../alta-medica/revocar` | [`app/(dashboard)/animales/[id]/page.tsx`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) | Formularios y botón `Emitir Alta Médica` exclusivos de `MedicoVeterinarioAliado` con candado `RN-01`. |
| `AdopcionesModule` | `POST/GET /api/solicitudes-adopcion`, `POST .../{retirar,cuestionario,visita-domiciliaria,aprobar,contrato}`, `GET /api/contratos`, `GET /api/contratos/:id/pdf` | [`app/(dashboard)/adopciones/page.tsx`](../apps/web/src/app/%28dashboard%29/adopciones/page.tsx) · [`lib/api.ts`](../apps/web/src/lib/api.ts) (`downloadContratoPdf`) · [`components/QrCodePreview.tsx`](../apps/web/src/components/QrCodePreview.tsx) | Aviso PII bajo `clausulas_especiales` (`H-WEB-04`/`OBS-01` cerrado), `encodeURIComponent` + `rel="noopener noreferrer"` (`H-WEB-09` cerrado) y guarda RBAC cliente (`H-WEB-10` cerrado). |
| `AdopcionesModule` | `GET /api/contratos/verificar/:hashQr` (`@Public()`) | [`app/verificar/[hashQr]/page.tsx`](../apps/web/src/app/verificar/[hashQr]/page.tsx) | Renderiza solo los 4 campos públicos (`0` PII, `RNF-02`); verificado en Chrome con `CTR-2026-0001`. |
| `SeguimientoModule` | `GET /api/seguimiento/contratos/:contratoId`, `POST .../hitos/:hitoId/reporte`, `POST .../verificar-atrasos`, `GET/POST .../alertas`, `PATCH .../alertas/:id/resolver`, `POST .../verificar-esterilizaciones`, `GET/POST /api/seguimiento/revocatorias`, `POST .../revocatorias/:id/ejecutar` | [`app/(dashboard)/seguimiento/page.tsx`](../apps/web/src/app/%28dashboard%29/seguimiento/page.tsx) | Carga expedientes persistidos vía `GET /api/seguimiento/revocatorias` al montar (cerrado `H-WEB-06`; panel de acciones visible para `canCreateRescate`: Admin/Coord). Evidencias validadas con `isSafeHttpUrl` + `rel="noopener noreferrer"`. |
| `DashboardModule` | `GET /api/dashboard/kpis` | [`app/(dashboard)/page.tsx`](../apps/web/src/app/%28dashboard%29/page.tsx) | Consume 4 KPIs y barras por estado FSM. |
