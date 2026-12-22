# Casos de Uso e Historias de Usuario — SGRH-SCZ

- **Proyecto:** Sistema Integral de Gestión de Refugios de Animales, Hogares Temporales y Adopciones con Seguimiento (`SGRH-SCZ`)
- **Alcance:** Todos los módulos implementados (Seguridad/RBAC, Auto-registro/Usuarios, Catálogos Operativos, Módulos 1–5, PDF/QR Público y Dashboard Gerencial).
- **Documentos Relacionados:** [01-PRD.md](01-PRD.md) · [02-SRS.md](02-SRS.md) · [06-PATRON-STRATEGY.md](06-PATRON-STRATEGY.md) · [07-MODULOS-Y-API.md](07-MODULOS-Y-API.md) · [05-CASOS-PRUEBA-Y-DEFECTOS.md](05-CASOS-PRUEBA-Y-DEFECTOS.md)

---

## 1. Mapa General de Casos de Uso por Actor

```mermaid
flowchart LR
    ADM["AdministradorRefugio"]
    COO["CoordinadorRescatesHogares"]
    VET["MedicoVeterinarioAliado"]
    EVA["EvaluadorAdopciones"]
    VOL["VoluntarioHogarTemporal"]
    POS["PostulanteAdoptante"]
    PUB["Ciudadano / Autoridad (Sin sesion)"]

    CU01["CU-01: Autenticarse (JWT)"]
    CU02["CU-02: Registrar rescate"]
    CU03["CU-03: Ficha y evaluacion conductual"]
    CU04["CU-04: Transicionar estado FSM"]
    CU05["CU-05: Filtrar y rankear hogares"]
    CU06["CU-06: Asignar / finalizar hogar"]
    CU07["CU-07: Bitacora y relevo"]
    CU08["CU-08: Vacunas y esterilizacion"]
    CU09["CU-09: Emitir / revocar alta medica"]
    CU10["CU-10: Postular y enviar cuestionario"]
    CU11["CU-11: Visita domiciliaria previa"]
    CU12["CU-12: Aprobar solicitud (RN-04)"]
    CU13["CU-13: Generar contrato QR e hitos"]
    CU14["CU-14: Verificar contrato QR"]
    CU15["CU-15: Seguimiento, alertas y revocatoria"]
    CU16["CU-16: Consultar KPIs gerenciales"]
    CU17["CU-17: Auto-registro y gestion de usuarios"]
    CU18["CU-18: Gestionar veterinarias y protocolos"]
    CU19["CU-19: Reasignar relevo de hogar"]
    CU20["CU-20: Descargar contrato PDF con QR"]
    CU21["CU-21: Alertas externas, esterilizacion y resolucion"]

    ADM --> CU01
    ADM --> CU02
    ADM --> CU05
    ADM --> CU06
    ADM --> CU11
    ADM --> CU12
    ADM --> CU13
    ADM --> CU15
    ADM --> CU16
    ADM --> CU17
    ADM --> CU18
    ADM --> CU19
    ADM --> CU20
    ADM --> CU21

    COO --> CU01
    COO --> CU02
    COO --> CU03
    COO --> CU04
    COO --> CU05
    COO --> CU06
    COO --> CU15
    COO --> CU16
    COO --> CU18
    COO --> CU19
    COO --> CU21

    VET --> CU01
    VET --> CU08
    VET --> CU09

    EVA --> CU01
    EVA --> CU03
    EVA --> CU11
    EVA --> CU12
    EVA --> CU13
    EVA --> CU15
    EVA --> CU16
    EVA --> CU20
    EVA --> CU21

    VOL --> CU01
    VOL --> CU07

    POS --> CU01
    POS --> CU10
    POS --> CU15
    POS --> CU17
    POS --> CU20

    PUB --> CU14
    PUB --> CU17
```

---

## 2. Historias de Usuario con Criterios de Aceptación (HU-01 a HU-21)

### Transversal: Seguridad y Acceso
- **HU-01 — Inicio de sesión y autorización por rol**
  - *Como* usuario registrado del sistema, *quiero* autenticarme con correo y contraseña para recibir un token de sesión con mi rol, *para* acceder únicamente a las operaciones autorizadas.
  - **Criterios de aceptación (Dado / Cuando / Entonces):**
    - *Dado* un usuario activo con credenciales válidas, *cuando* invoca `POST /api/auth/login`, *entonces* recibe `200 OK` con `access_token` HS256 (`8 h`) sin exponer `password_hash`.
    - *Dado* un usuario sin token en una ruta protegida, *cuando* intenta operar, *entonces* `AuthGuard` responde `401 Unauthorized`.
    - *Dado* un usuario cuyo rol no está permitido en la política Strategy (`RBAC_CONTEXT`), *cuando* invoca el endpoint, *entonces* `RolesGuard` responde `403 Forbidden` (`FORBIDDEN_ROLE`).

### Módulo 1: Rescate, Identificación y Trazabilidad
- **HU-02 — Registro de rescate priorizado (`RF-01`)**
  - *Como* `CoordinadorRescatesHogares`, *quiero* registrar denuncias de rescate con zona de Santa Cruz y nivel de urgencia, *para* activar el SLA correcto y generar el expediente único del animal.
  - **Criterios:** Crea correlativos `REP-YYYY-NNNNNN` y `SCZ-YYYY-NNNNNN`, calcula SLA/cuarentena mediante `PrioridadRescateContext` (`Critica` = 15 min + cuarentena inmediata) e inserta 2 filas inmutables en `historial_estado_animal` (`null -> Reportado`, `Reportado -> EnCuarentena`).
- **HU-03 — Ficha biométrica y evaluación conductual (`RF-02`)**
  - *Como* coordinador o evaluador, *quiero* registrar la ficha física (`color_pelaje`, microchip opcional, foto) y el perfil conductual (`nivel_energia 1..5`, sociabilidad y `requiere_patio_cerrado`), *para* habilitar el paso a atención clínica y evaluar futuras adopciones.
  - **Criterios:** Rechaza `nivel_energia` fuera de `1..5` (`23514` / `422`), permite múltiples microchips `NULL` pero no duplicados (`23505`), y admite reevaluaciones conductuales.
- **HU-04 — Transición auditada de estado FSM (`RF-03`, `SRS §3.1`)**
  - *Como* coordinador, *quiero* cambiar el estado de un animal respetando las reglas del ciclo de vida, *para* mantener un historial `append-only` confiable.
  - **Criterios:** `AnimalTransitionContext` bloquea `EnCuarentena -> EnTratamiento` sin ficha o evaluación (`422`), bloquea saltos ilegales (`409`), actualiza `version + 1` y prohíbe `UPDATE`/`DELETE` en `historial_estado_animal` (`SQLSTATE 55000`).

### Módulo 2: Hogares Temporales y Relevo
- **HU-05 — Búsqueda y ranking inteligente de hogares (`RF-05`)**
  - *Como* `CoordinadorRescatesHogares`, *quiero* filtrar automáticamente hogares elegibles y ordenarlos por cupo libre, misma zona o prioridad de cuarentena, *para* ubicar rápidamente al animal en un entorno seguro.
  - **Criterios:** `ElegibilidadHogarContext` exige los 6 criterios (`estado_habilitacion=Activo`, cupo libre, especie, cuarentena, cachorro `< 4 m`, patio cerrado) y `RankingHogarContext` ordena según la estrategia elegida (`MayorCupoLibre`, `MismaZona`, `PrioridadCuarentena`).
- **HU-06 — Asignación concurrente segura de hogar temporal (`RN-02`, `RF-04`)**
  - *Como* coordinador, *quiero* asignar un animal a un hogar disponible con control de concurrencia optimista, *para* evitar sobreocupar un voluntario ante dos solicitudes simultáneas.
  - **Criterios:** Al competir 2 peticiones por el último cupo (`CP-02`), exactamente una devuelve `201` (`cupos = 2`, `version = 2`) y la otra falla con `409 Conflict` (`CONCURRENCY_CONFLICT`). Además PostgreSQL bloquea exceso o negativos (`chk_capacidad_ocupados_rango`).
- **HU-07 — Bitácora diaria y solicitud de relevo (`RF-06`)**
  - *Como* `VoluntarioHogarTemporal`, *quiero* registrar la evolución diaria y solicitar un relevo con fecha límite únicamente en mis asignaciones activas, *para* alertar al coordinador ante cualquier emergencia personal.
  - **Criterios:** Si un voluntario intenta escribir en la asignación de otro, recibe `403 Forbidden`; URLs de evidencia validan esquemas seguros (`http`/`https`).

### Módulo 3: Protocolo Sanitario y Alta Médica
- **HU-08 — Consulta y aplicación del plan sanitario por especie (`RF-07`)**
  - *Como* `MedicoVeterinarioAliado`, *quiero* consultar los requisitos pendientes de un perro o gato y registrar dosis aplicadas, *para* garantizar el esquema completo antes de autorizar adopción.
  - **Criterios:** `ProtocoloEspecieContext` excluye `Esterilizacion` del listado de vacunas obligatorias no quirúrgicas; rechaza aplicar un protocolo de `Gato` a un `Perro` (`422`).
- **HU-09 — Esterilización y exención etaria o médica (`RF-08`)**
  - *Como* `MedicoVeterinarioAliado`, *quiero* registrar una esterilización realizada o una exención formal diferida para cachorros `< 4` meses o contraindicación clínica, *para* asegurar trazabilidad del compromiso quirúrgico.
  - **Criterios:** `EsterilizacionPolicyContext` rechaza `ExentoPorEdad` si `edad_estimada_meses >= 4`, exige `motivo_exencion_temporal` y `fecha_compromiso_diferido` para exenciones, y `fecha_cirugia` para `Realizada`.
- **HU-10 — Emisión y revocación exclusiva del alta médica (`RN-01`, `RF-09`)**
  - *Como* `MedicoVeterinarioAliado`, *quiero* ser el único rol autorizado para emitir o revocar `AltaMedicaAdopcion`, *para* impedir entregas sin respaldo clínico.
  - **Criterios:** Un `VoluntarioHogarTemporal` recibe `403` (`CP-05`); sin esterilización o vacunas completas, incluso el veterinario recibe `422` y el animal sigue en `EnTratamiento` (`CP-01`). Al aprobar, emite `CERT-YYYY-NNNNNN` y pasa el animal a `ListoParaAdopcion`.

### Módulo 4: Proceso de Adopción, Scoring y Contrato QR
- **HU-11 — Postulación y evaluación automática de compatibilidad (`RN-03`, `RF-10`)**
  - *Como* `PostulanteAdoptante`, *quiero* postular a un animal disponible y completar el cuestionario de idoneidad, *para* conocer de forma objetiva si cumplo los requisitos de convivencia y seguridad.
  - **Criterios:** El postulante siempre se evalúa bajo el perfil `Estandar` (sin poder manipular `perfil_evaluacion`); los evaluadores pueden aplicar `AltaEnergia` (umbral `75`). Si falta cerramiento cuando `requiere_patio_cerrado = true` o hay niños cuando `apto_con_ninos = false`, la solicitud pasa automáticamente a `Rechazada` (`CP-03`).
- **HU-12 — Registro de visita domiciliaria previa (`RF-11`)**
  - *Como* `EvaluadorAdopciones`, *quiero* documentar la visita domiciliaria previa y su resultado (`Aprobada`, `Condicionada`, `Rechazada`), *para* habilitar o detener la aprobación final.
  - **Criterios:** Ninguna solicitud puede aprobarse sin `VisitaDomiciliariaPrevia.resultado_visita === 'Aprobada'`; URLs fotográficas pasan `optionalSafeUrl`.
- **HU-13 — Aprobación exclusiva y atómica de solicitud (`RN-04`)**
  - *Como* `EvaluadorAdopciones`, *quiero* aprobar una única solicitud para un animal, *para* cerrar automáticamente todas las demás postulaciones activas sin condiciones de carrera.
  - **Criterios:** En una sola transacción (`CP-04`), la solicitud #1 pasa a `Aprobada`, las restantes activas pasan a `CanceladaPorAdopcion`, el animal pasa a `EnProcesoAdopcion` (`version + 1`) y PostgreSQL impide una segunda adjudicación (`uq_solicitud_adjudicada_por_animal`).
- **HU-14 — Contrato responsable con QR público sin datos sensibles (`RF-12`, `RF-13`, `RNF-02`)**
  - *Como* evaluador o ciudadano, *quiero* generar un contrato con hash QR único y verificar su vigencia sin iniciar sesión, *para* comprobar autenticidad sin exponer cédula, dirección ni teléfono del adoptante.
  - **Criterios:** Al generar contrato se crea `hash_verificacion_qr` SHA-256, se libera el cupo activo de hogar temporal y se programan 3 hitos (`30/90/180` días o `15/60/120` para `IntensivoCachorro`). `GET /api/contratos/verificar/:hashQr` devuelve únicamente `ContratoVerificacionPublicaDTO` (`CP-08`).

### Módulo 5: Seguimiento Post-Adopción y Dashboard
- **HU-15 — Seguimiento, alertas tempranas y revocatoria (`RF-14`, `RF-15`, `RN-05`)**
  - *Como* coordinador o evaluador, *quiero* calificar visitas post-adopción, detectar atrasos `> 7` días, consultar de forma persistente los expedientes de revocatoria (`GET /api/seguimiento/revocatorias`, sin PII) y abrir/ejecutar revocatorias (Admin/Coordinador), *para* proteger el bienestar animal y cerrar adopciones exitosas tras los 3 hitos cumplidos.
  - **Criterios:** `PostulanteAdoptante` solo puede consultar sus hitos (sin autocalificarse ni cerrar el contrato; `403` en `GET /api/seguimiento/revocatorias`). Atrasos `> 7` días (`CP-09`) o calificaciones `Deficiente`/`Critico` disparan `alerta_riesgo_bienestar` con `habilitar_revocatoria: true`, deduplicando alertas sobre `Abierta`/`EnInvestigacion`/`EscaladaRevocatoria` (`OBS-03`). `GET /api/seguimiento/revocatorias` devuelve expedientes persistidos (`EXP-2026-0001` en seed) ordenados por `fecha_apertura DESC, creado_en DESC` sin PII de adoptante (`H-WEB-06`). Ejecutar revocatoria anula el contrato, pone `alta_medica_adopcion.vigente = false` y retorna el animal `Adoptado -> EnTratamiento`.
- **HU-16 — Tablero gerencial de KPIs (`PRD §1.3`)**
  - *Como* administrador, coordinador o evaluador, *quiero* consultar indicadores agregados en tiempo real (`GET /api/dashboard/kpis`), *para* monitorear ocupación de hogares, estados de animales, cumplimiento de seguimiento y alertas críticas abiertas.

### Ampliación Operativa, PDF y Alertas Completas (`HU-17` a `HU-21`)
- **HU-17 — Auto-registro público y gestión de usuarios (`UsuariosModule`, `AuthModule`)**
  - *Como* ciudadano, *quiero* registrarme mediante `POST /api/auth/register` como `PostulanteAdoptante` (`>= 21` años), y *como* `AdministradorRefugio`, *quiero* listar, crear y activar/desactivar cuentas (`/api/usuarios`) sin exponer `password_hash` ni poder desactivar mi propia cuenta.
  - **Criterios:** `POST /api/auth/register` rechaza cualquier `rol` distinto de `PostulanteAdoptante` con `422` y menores de 21 años con `422`. `GET/POST/PATCH /api/usuarios` exige `GESTIONAR_USUARIOS` (`403` a otros roles) y bloquea autodesactivación con `422`.
- **HU-18 — Administración de catálogos operativos (`CatalogosModule`)**
  - *Como* `AdministradorRefugio` o `CoordinadorRescatesHogares`, *quiero* crear y actualizar veterinarias aliadas (`/api/veterinarias`) y protocolos sanitarios por especie (`/api/protocolos-sanitarios`), permitiendo lectura autenticada a los 6 roles (`VER_CATALOGO_ANIMALES`).
  - **Criterios:** `POST/PATCH` requieren `GESTIONAR_CATALOGOS` (`403` a `PostulanteAdoptante` y otros roles sin permiso); `GET` admite filtros `?convenio_activo` y `?especie`.
- **HU-19 — Gestión de hogares, bitácora y reasignación atómica de relevos (`HogaresModule`, `RescatesModule`)**
  - *Como* coordinador, *quiero* registrar hogares (`POST /api/hogares`), ajustar capacidades (`PATCH /api/hogares/:id/capacidad`), transicionar estados de reporte (`PATCH /api/rescates/:id/estado`), consultar asignaciones/bitácoras/relevos y reasignar un relevo en una única transacción ACID (`POST /api/relevos/:id/reasignar`).
  - **Criterios:** Bloquea reducir `capacidad_maxima_total` bajo `cupos_ocupados_actuales` (`422`); `POST /api/relevos/:id/reasignar` marca la asignación previa `Relevada`, decrementa su cupo, incrementa el cupo destino con bloqueo optimista, crea la nueva asignación `Activa` y deja el relevo en `Reasignado`.
- **HU-20 — Retiro de solicitud y descarga de contrato PDF 1.4 con QR (`RF-12`, `RNF-02`)**
  - *Como* `PostulanteAdoptante` o evaluador, *quiero* retirar una solicitud propia (`POST /api/solicitudes-adopcion/:id/retirar`), listar mis contratos (`GET /api/contratos`) y descargar el PDF real (`GET /api/contratos/:id/pdf`) con hash SHA-256 y URL QR pública.
  - **Criterios:** Valida *ownership* (`403` para contratos o solicitudes ajenos), sanitiza el nombre de archivo en `Content-Disposition`, incluye cabecera `X-Content-Type-Options: nosniff`, genera `%PDF-1.4 ... %%EOF` válido sin PII (`ci_documento`, `direccion_domicilio`, `telefono_contacto`).
- **HU-21 — Alertas por denuncia externa, esterilización vencida y resolución (`SeguimientoModule`)**
  - *Como* coordinador o evaluador, *quiero* registrar denuncias externas (`POST /api/seguimiento/alertas`), ejecutar la verificación idempotente de esterilizaciones diferidas vencidas (`POST /api/seguimiento/verificar-esterilizaciones`) y resolver alertas (`PATCH /api/seguimiento/alertas/:id/resolver`).
  - **Criterios:** Usa `DenunciaExternaAlertaStrategy` (`Critica`, `habilitar_revocatoria: true`, exigiendo contrato `Vigente` — `422` en otros estados, `OBS-03`) e `IncumplimientoEsterilizacionAlertaStrategy` (`Alta`, deduplicando sobre `Abierta`/`EnInvestigacion`/`EscaladaRevocatoria`); exige `resolucion_tomada` al pasar a `Resuelta` (`422`) y valida FSM con `assertTransicionAlertaBienestar` (`409` desde estados terminales).

---

## 3. Especificación Detallada de Casos de Uso Críticos (CU)

| ID | Caso de Uso | Actor Principal | Precondiciones | Flujo Principal | Flujos Alternos / Excepción | Postcondiciones |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CU-01** | Autenticarse con JWT | Cualquier usuario activo | Usuario sembrado/registrado con `password_hash` `bcrypt`. | 1. Envía `email` y `password` a `POST /api/auth/login`. 2. Verifica hash. 3. Emite JWT `HS256` (`8 h`). | Credenciales erróneas o inactivo → `401`. | Sesión stateless verificable con `timingSafeEqual`. |
| **CU-02** | Registrar rescate en vía pública | `CoordinadorRescatesHogares` | Sesión válida con `CREAR_RESCATE`. | 1. Ingresa ubicación, urgencia y datos del animal. 2. `PrioridadRescateContext` calcula SLA. 3. Inserta reporte, animal (`EnCuarentena`) y 2 filas en historial. | Datos inválidos → `422`. | Código `SCZ-YYYY-NNNNNN` y trazabilidad inicial creada. |
| **CU-06** | Asignar hogar temporal (concurrencia) | `CoordinadorRescatesHogares` | Animal existente y hogar `Activo`. | 1. `ElegibilidadHogarContext` verifica 6 reglas. 2. TX ACID incrementa `cupos_ocupados_actuales` y `version`. 3. Crea asignación `Activa`. | Sin cupo / no elegible → `422`. Conflicto `version` o carrera por último cupo → `409`. | Cupo reservado sin exceder `capacidad_maxima_total`. |
| **CU-09** | Emitir Alta Médica (`RN-01`) | `MedicoVeterinarioAliado` | Animal en `EnTratamiento`, rol veterinario. | 1. `ProtocoloEspecieContext` filtra obligatorios no quirúrgicos. 2. `EsterilizacionPolicyContext` valida cirugía o exención. 3. Inserta certificado, pasa a `ListoParaAdopcion` y registra historial. | Rol ≠ veterinario → `403`. Faltan vacunas o esterilización → `422` sin alterar estado. | Animal apto y certificado `CERT-*` vigente. |
| **CU-10** | Evaluar cuestionario (`RN-03`) | `PostulanteAdoptante` / `EvaluadorAdopciones` | Solicitud creada para animal `ListoParaAdopcion`. | 1. Envía cuestionario. 2. `PerfilEvaluacionAdopcionContext` aplica 5 criterios y 2 reglas duras. 3. Persiste puntaje y estado resultante. | Falta cerramiento o incompatibilidad con niños, o puntaje `< umbral` → `Rechazada` automática. | Cuestionario y puntaje auditables con `desglose_puntaje`. |
| **CU-12** | Aprobar solicitud exclusiva (`RN-04`) | `EvaluadorAdopciones` | Visita domiciliaria `Aprobada`. | 1. TX bloquea animal (`version`). 2. Solicitud #1 → `Aprobada`. 3. Otras activas → `CanceladaPorAdopcion`. 4. Animal → `EnProcesoAdopcion` + historial. | Visita no aprobada → `422`. Carrera optimista o doble adjudicación → `409`. | Exactamente 1 solicitud adjudicada por animal. |
| **CU-13** | Formalizar contrato y programar hitos | `EvaluadorAdopciones` | Solicitud en `Aprobada`. | 1. Crea contrato `CTR-*` con `hash_verificacion_qr` SHA-256. 2. Solicitud → `ContratoFirmado`, animal → `Adoptado`. 3. Libera hogar temporal. 4. `CalendarioHitosContext` crea 3 hitos. | Solicitud no aprobada → `409`. URL PDF insegura → `422`. | Contrato vigente + 3 hitos automáticos en BD. |
| **CU-14** | Verificar contrato público QR | Ciudadano / Autoridad | Ninguna (ruta `@Public()`). | 1. Abre `GET /api/contratos/verificar/:hashQr`. 2. `proyectarContratoPublicoQr` filtra campos públicos. | Hash inexistente → `404`. | Solo expone contrato, animal, fecha entrega y vigencia (`0` PII). |
| **CU-15** | Alertas y ejecución de revocatoria | `CoordinadorRescatesHogares` | Contrato `Vigente`, hito atrasado `> 7 d` o visita `Deficiente`/`Critico`. | 1. `AlertaBienestarContext` crea alerta con `habilitar_revocatoria: true`. 2. Se abre expediente `EXP-*`, persistente y consultable vía `GET /api/seguimiento/revocatorias` (sin PII). 3. Ejecutar revocatoria anula contrato, revoca alta médica y retorna animal a `EnTratamiento`. | Expediente ya ejecutado → `409`. Autocalificación por postulante o consulta de revocatorias por rol no autorizado → `403`. | Animal protegido y reingresado al flujo clínico con historial intacto. |

*(Los casos `CU-03`, `CU-04`, `CU-05`, `CU-07`, `CU-08`, `CU-11` y `CU-16` corresponden directamente a las historias `HU-03`, `HU-04`, `HU-05`, `HU-07`, `HU-08`/`HU-09`, `HU-12` y `HU-16`, documentadas con su contrato exacto en [07-MODULOS-Y-API.md](07-MODULOS-Y-API.md).)*

---

## 4. Matriz Completa de Trazabilidad

| HU / CU | RF / RN / RNF | Familia Strategy Involucrada | Endpoint Principal | Ruta UI (`apps/web`) | Caso de Prueba (CP) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `HU-01` / `CU-01` | `RNF-01` | `RbacAuthorizationContext` + `RoleNavigationContext` | `POST /api/auth/login`, `GET /api/auth/me` | [`/login`](../apps/web/src/app/login/page.tsx) · `DashboardLayout` | `CP-05` + E2E |
| `HU-02` / `CU-02` | `RF-01`, `RF-03` | `PrioridadRescateContext` | `POST /api/rescates` | [`/`](../apps/web/src/app/%28dashboard%29/page.tsx) · [`/animales`](../apps/web/src/app/%28dashboard%29/animales/page.tsx) | `CP-06` *(UI imp., QA pend.)* |
| `HU-03` / `CU-03` | `RF-02` | `AnimalTransitionContext` | `PUT /api/animales/:id/ficha`, `POST .../evaluacion-conductual` | [`/animales/[id]`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) | `schema-integrity.spec.ts` |
| `HU-04` / `CU-04` | `RF-03` | `AnimalTransitionContext` | `POST /api/animales/:id/transicion` | [`/animales/[id]`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) | `strategy-pattern.spec.ts` + BD |
| `HU-05` / `CU-05` | `RF-05` | `ElegibilidadHogarContext`, `RankingHogarContext` | `GET /api/hogares/elegibles/:animalId` | [`/hogares`](../apps/web/src/app/%28dashboard%29/hogares/page.tsx) (tab `Red de Hogares` / `Relevos`) | `strategy-pattern.spec.ts` |
| `HU-06` / `CU-06` | `RN-02`, `RF-04`, `RNF-03` | `ElegibilidadHogarContext` | `POST /api/asignaciones-hogar` | [`/hogares`](../apps/web/src/app/%28dashboard%29/hogares/page.tsx) (modal `Asignar animal`) | **`CP-02`** *(BD + E2E OK)* |
| `HU-07` / `CU-07` | `RF-06` | `RbacAuthorizationContext` | `POST /api/asignaciones-hogar/:id/bitacora`, `.../relevo` | [`/hogares`](../apps/web/src/app/%28dashboard%29/hogares/page.tsx) (tab `Asignaciones y Bitácora`) | `CP-10` *(estático OK; QA visual pend.)* |
| `HU-08` / `CU-08` | `RF-07` | `ProtocoloEspecieContext` | `POST /api/animales/:id/vacunas` | [`/animales/[id]`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) | `strategy-pattern.spec.ts` + E2E |
| `HU-09` / `CU-08` | `RF-08`, `RN-01` | `EsterilizacionPolicyContext` | `POST /api/animales/:id/esterilizacion` | [`/animales/[id]`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) | `CP-07` *(UI imp., QA pend.)* |
| `HU-10` / `CU-09` | `RN-01`, `RF-09` | `EsterilizacionPolicyContext`, `ProtocoloEspecieContext`, `RbacAuthorizationContext` | `POST /api/animales/:id/alta-medica` | [`/animales/[id]`](../apps/web/src/app/%28dashboard%29/animales/[id]/page.tsx) *(candado visual `RN-01`)* | **`CP-01`**, **`CP-05`** *(OK)* |
| `HU-11` / `CU-10` | `RN-03`, `RF-10` | `PerfilEvaluacionAdopcionContext` | `POST /api/solicitudes-adopcion/:id/cuestionario` | [`/adopciones`](../apps/web/src/app/%28dashboard%29/adopciones/page.tsx) (tab `Solicitudes`) | **`CP-03`** *(Dom. + E2E OK)* |
| `HU-12` / `CU-11` | `RF-11` | `RbacAuthorizationContext` | `POST /api/solicitudes-adopcion/:id/visita-domiciliaria` | [`/adopciones`](../apps/web/src/app/%28dashboard%29/adopciones/page.tsx) (tab `Solicitudes`) | E2E (`strategy-api-e2e`) |
| `HU-13` / `CU-12` | `RN-04`, `RNF-03` | `RbacAuthorizationContext` | `POST /api/solicitudes-adopcion/:id/aprobar` | [`/adopciones`](../apps/web/src/app/%28dashboard%29/adopciones/page.tsx) (tab `Solicitudes`) | **`CP-04`** *(BD + E2E OK)* |
| `HU-14` / `CU-13`, `CU-14` | `RF-12`, `RF-13`, `RNF-02` | `CalendarioHitosContext`, `proyectarContratoPublicoQr` | `POST .../contrato`, `GET /api/contratos/verificar/:hashQr` | [`/adopciones`](../apps/web/src/app/%28dashboard%29/adopciones/page.tsx) (tab `Contratos y QR`) · [`/verificar/[hashQr]`](../apps/web/src/app/verificar/%5BhashQr%5D/page.tsx) | **`CP-08`** *(E2E + Chrome en vivo OK)* |
| `HU-15` / `CU-15` | `RF-14`, `RF-15`, `RN-05` | `AlertaBienestarContext` | `POST .../reporte`, `POST .../verificar-atrasos`, `GET/POST .../revocatorias` | [`/seguimiento`](../apps/web/src/app/%28dashboard%29/seguimiento/page.tsx) | **`CP-09`** *(E2E + `GET revocatorias` OK; UI aut. pend.)* |
| `HU-16` / `CU-16` | `PRD §1.3`, `RNF-06` | `RbacAuthorizationContext` | `GET /api/dashboard/kpis` | [`/`](../apps/web/src/app/%28dashboard%29/page.tsx) | E2E (`strategy-api-e2e`) |
| `HU-17` / `CU-17` | `RNF-01` | `RbacAuthorizationContext` (`GESTIONAR_USUARIOS`) | `POST /api/auth/register`, `GET/POST/PATCH /api/usuarios` | [`/login`](../apps/web/src/app/login/page.tsx) (tab `Quiero adoptar`) · [`/admin`](../apps/web/src/app/%28dashboard%29/admin/page.tsx) (tab `Usuarios`) | E2E (`extended-api-e2e`) |
| `HU-18` / `CU-18` | `RF-07`, `RNF-01` | `RbacAuthorizationContext` (`GESTIONAR_CATALOGOS`) | `GET/POST/PATCH /api/veterinarias`, `.../protocolos-sanitarios` | [`/admin`](../apps/web/src/app/%28dashboard%29/admin/page.tsx) (tabs `Veterinarias`, `Protocolos`) | E2E (`extended-api-e2e`) |
| `HU-19` / `CU-19` | `RF-04`, `RF-06`, `RN-02`, `RNF-03` | `ElegibilidadHogarContext`, `soporte.fsm` | `PATCH /api/rescates/:id/estado` *(sin vista)*, `POST /api/hogares`, `PATCH .../capacidad`, `GET .../bitacora`, `POST /api/relevos/:id/reasignar` | [`/hogares`](../apps/web/src/app/%28dashboard%29/hogares/page.tsx) (tabs `Red`, `Asignaciones`, `Relevos`) | E2E (`extended-api-e2e`) |
| `HU-20` / `CU-20` | `RF-12`, `RNF-02` | `RbacAuthorizationContext` (`RETIRAR_SOLICITUD_PROPIA`) | `POST .../retirar`, `GET /api/contratos`, `GET /api/contratos/:id/pdf` | [`/adopciones`](../apps/web/src/app/%28dashboard%29/adopciones/page.tsx) (tabs `Solicitudes`, `Contratos y QR`) | E2E (`extended-api-e2e`) |
| `HU-21` / `CU-21` | `RF-08`, `RF-14`, `RN-05` | `AlertaBienestarContext` (`DenunciaExterna`, `IncumplimientoEsterilizacion`), `soporte.fsm` | `POST /api/seguimiento/alertas`, `PATCH .../resolver`, `POST .../verificar-esterilizaciones` | [`/seguimiento`](../apps/web/src/app/%28dashboard%29/seguimiento/page.tsx) | E2E (`extended-api-e2e`) |
