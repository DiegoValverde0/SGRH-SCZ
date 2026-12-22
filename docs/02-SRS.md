# Especificación de Requerimientos de Software (SRS) — SGRH-SCZ

- **Estándar de Referencia:** ISO/IEC/IEEE 29148:2018
- **Sistema:** SGRH-SCZ v1.0
- **Autor:** Diego Alexander Valverde Ribera

---

## 1. Requerimientos Funcionales (RF)

### 1.1 Módulo 1: Rescate e Ingreso
- **RF-01 (Registro de Rescate):** El sistema debe permitir registrar denuncias de rescate con ubicación por zona o coordenadas geográficas, nivel de urgencia y fotografía inicial, asignando automáticamente un código correlativo único (`SCZ-YYYY-NNNN`).
- **RF-02 (Identificación Biométrica y Conductual):** El sistema debe exigir el registro completo de características físicas (`FichaIdentificacion`) y evaluación conductual (`EvaluacionConductual`) antes de habilitar la transición de un animal desde `EnCuarentena` hacia `ListoParaAdopcion`.
- **RF-03 (Auditoría Inmutable de Estados):** Todo cambio de estado de un animal debe persistirse automáticamente en `HistorialEstadoAnimal` con marca de tiempo, identificador del usuario responsable y justificación textual, sin posibilidad de edición o eliminación posterior (`append-only`).

### 1.2 Módulo 2: Hogares Temporales
- **RF-04 (Gestión de Capacidad Dinámica):** El sistema debe actualizar `cupos_ocupados_actuales` de forma transaccional cada vez que se inicia o finaliza una `AsignacionHogarTemporal`, impidiendo superar `capacidad_maxima_total`.
- **RF-05 (Filtro Inteligente de Hogares):** Al gestionar la asignación de un hogar de paso, el sistema debe filtrar exclusivamente voluntarios en estado `Activo` que acepten la especie del animal, dispongan de cupos libres y cumplan el requisito de cuarentena cuando corresponda.
- **RF-06 (Bitácora y Relevo de Emergencia):** El voluntario debe poder registrar reportes diarios de evolución en `BitacoraCuidadoHogar` y emitir una `SolicitudRelevoHogar` con fecha límite, generando una alerta prioritaria para el coordinador.

### 1.3 Módulo 3: Protocolo Sanitario
- **RF-07 (Plan Sanitario Paramétrico):** El sistema debe generar automáticamente la lista de requisitos sanitarios aplicables a cada ejemplar según su especie y edad estimada utilizando `ProtocoloSanitarioEspecie`.
- **RF-08 (Control de Esterilización y Exenciones):** El sistema debe registrar la cirugía de esterilización o, en caso de cachorros o contraindicación clínica, exigir una fecha compromiso de esterilización diferida que disparará una alerta automática al cumplirse el plazo.
- **RF-09 (Emisión de Alta Médica):** Únicamente un usuario autenticado con el rol `MedicoVeterinarioAliado` puede emitir el `AltaMedicaAdopcion`, debiendo el sistema rechazar la operación si existen requisitos obligatorios del protocolo sin cumplir.

### 1.4 Módulo 4: Proceso de Adopción
- **RF-10 (Motor de Evaluación y Compatibilidad):** Al enviarse un `CuestionarioEvaluacion`, el sistema debe calcular el puntaje ponderado (0–100) mediante el patrón **Strategy** (`PerfilEvaluacionAdopcionContext`: perfiles `Estandar` con umbral `70` y `AltaEnergia` con umbral `75`; los postulantes siempre se evalúan con `Estandar`) y cruzar automáticamente variables críticas (`tiene_cerramiento`, `hay_ninos_menores`, `horas_solo_al_dia`) frente a `EvaluacionConductual`.
- **RF-11 (Gestión de Visita Domiciliaria):** El evaluador debe registrar fecha de ejecución, hallazgos del entorno y evidencia fotográfica de la visita previa; ninguna solicitud puede pasar a estado `Aprobada` sin una `VisitaDomiciliariaPrevia` con resultado `Aprobada`.
- **RF-12 (Generación de Contrato PDF con QR):** Al formalizar la adopción, el sistema debe generar un documento PDF descargable que incorpore un código QR vinculado a un endpoint público de verificación de autenticidad del contrato y estado sanitario. *(Estado actual: **implementado en backend** — `GET /api/contratos/:id/pdf` entrega un PDF `1.4` real descargable generado por `buildContratoAdopcionPdf` sin dependencias externas, con `hash_verificacion_qr` SHA-256, URL QR pública `/api/contratos/verificar/:hashQr`, cabecera `X-Content-Type-Options: nosniff` y cero PII [`RNF-02`]; queda pendiente únicamente la renderización de imagen gráfica QR en la capa web `apps/web`.)*

### 1.5 Módulo 5: Seguimiento y Protección
- **RF-13 (Programación Automática de Hitos):** Al firmarse un contrato de adopción, el sistema debe crear automáticamente tres registros en `CalendarioSeguimiento` programados a los `30`, `90` y `180` días calendario contados desde `fecha_entrega_animal`.
- **RF-14 (Evaluación Post-Adopción y Alertas):** Si un hito vence sin reporte tras el período de gracia de 7 días o recibe calificación `Deficiente` o `Critico`, el sistema debe crear una `AlertaRiesgoBienestar` de severidad `Alta` o `Critica` (habilitando revocatoria según `RN-05`). La calificación formal de hitos y el cierre automático del contrato se restringen exclusivamente a roles con `REGISTRAR_SEGUIMIENTO` (impidiendo autocalificación por `PostulanteAdoptante`).
- **RF-15 (Expediente de Revocatoria):** Ante incumplimiento grave comprobado, el administrador o coordinador puede abrir un `ExpedienteRevocatoriaRescate`, anular el contrato vigente y reingresar el animal al flujo clínico del refugio conservando íntegramente su historial previo.

---

## 2. Requerimientos No Funcionales (RNF)

- **RNF-01 (Seguridad y Control de Acceso):** Autenticación basada en tokens JWT `HS256` firmados con expiración de `8 h` y verificados con `crypto.timingSafeEqual`, almacenamiento de contraseñas mediante `bcrypt` (`$2b$`), `AuthGuard` + `RolesGuard` globales (*fail-closed*) y autorización RBAC evaluada mediante `RbacAuthorizationContext` (`@RequireAction`) en cada endpoint no público.
- **RNF-02 (Protección de Datos Personales):** Los números de cédula de identidad (`ci_documento`), direcciones exactas y teléfonos de voluntarios y adoptantes solo serán visibles para roles operativos autorizados (`Administrador`, `Coordinador` y `Evaluador`). La vista pública de verificación mediante QR expondrá exclusivamente el código único del animal, el número de contrato y su estado de vigencia.
- **RNF-03 (Integridad Transaccional y Concurrencia):** Las operaciones críticas —asignación de cupos en hogares temporales y aprobación exclusiva de solicitudes de adopción— deben ejecutarse dentro de transacciones ACID con control de concurrencia optimista (columna `version` con predicado `WHERE version = ...` en Drizzle ORM / PostgreSQL) para prevenir condiciones de carrera.
- **RNF-04 (Integridad Referencial y Trazabilidad):** Se prohíbe el borrado físico (`SQL DELETE`) sobre entidades transaccionales y clínicas (`AnimalRescatado`, `HistorialEstadoAnimal`, `AplicacionVacunaTratamiento` y `ContratoAdopcionResponsable`), aplicándose exclusivamente borrado lógico o transiciones de estado.
- **RNF-05 (Usabilidad y Diseño Responsivo):** La interfaz debe adaptarse fluidamente tanto a escritorio (gestión administrativa y analítica) como a dispositivos móviles (registro de rescates en campo, bitácoras diarias y visitas domiciliarias), cumpliendo las 10 heurísticas de Nielsen, ISO 9241-110 y contraste WCAG AA.
- **RNF-06 (Rendimiento y Tiempos de Respuesta):** Las consultas de filtrado de animales disponibles, búsqueda de hogares temporales con cupo libre y paneles de indicadores gerenciales deben responder en un tiempo `<= 1,5 segundos` (percentil 95) con volúmenes de hasta `10.000` registros históricos.

---

## 3. Máquinas de Estado Finitas (FSM)

> **Implementación:** Las transiciones y guardas de `AnimalRescatado` se verifican mediante estrategias concretas en `AnimalTransitionContext` ([`transicion-animal.strategies.ts`](../packages/domain/src/strategies/rescate/transicion-animal.strategies.ts)), y las de `SolicitudAdopcion` mediante [`solicitud-adopcion.fsm.ts`](../packages/domain/src/fsm/solicitud-adopcion.fsm.ts). Véase el detalle completo en [06-PATRON-STRATEGY.md](06-PATRON-STRATEGY.md).

### 3.1 Ciclo de Vida de `AnimalRescatado`

| Estado Actual | Evento Disparador | Estado Siguiente | Condición de Guarda (Guard) | Efecto Secundario (Side Effect) |
| :--- | :--- | :--- | :--- | :--- |
| `Reportado` | Confirmar rescate en campo | `EnCuarentena` | Existe `ReporteRescate` válido | Genera `codigo_unico_animal` y registra entrada en `HistorialEstadoAnimal`. |
| `EnCuarentena` | Ingresar a atención clínica | `EnTratamiento` | `FichaIdentificacion` y `EvaluacionConductual` completas | Habilita el registro de protocolos sanitarios. |
| `EnTratamiento` | Emitir alta veterinaria | `ListoParaAdopcion` | `AltaMedicaAdopcion.vigente == true` | Publica ficha en el catálogo público de adopción. |
| `ListoParaAdopcion` | Aprobar una solicitud | `EnProcesoAdopcion` | Exactamente 1 `SolicitudAdopcion` en estado `Aprobada` | Bloquea nuevas postulaciones sobre el animal. |
| `EnProcesoAdopcion` | Firmar contrato y entregar | `Adoptado` | `ContratoAdopcionResponsable` firmado | Libera cupo en `CapacidadHogar` y crea 3 hitos en `CalendarioSeguimiento`. |
| `Adoptado` | Completar los 3 hitos OK | `CerradoExitoso` | Los 3 hitos en estado `Cumplido` sin alertas abiertas | Archiva expediente como adopción exitosa. |
| `Adoptado` | Ejecutar revocatoria | `EnTratamiento` | `ExpedienteRevocatoriaRescate` en estado `Ejecutada` | Revoca `AltaMedicaAdopcion` (`vigente = false`) y exige nueva evaluación clínica. |

### 3.2 Ciclo de Vida de `SolicitudAdopcion`

| Estado Actual | Evento Disparador | Estado Siguiente | Condición de Guarda (Guard) | Efecto Secundario (Side Effect) |
| :--- | :--- | :--- | :--- | :--- |
| `Recibida` | Ejecutar motor de scoring | `EnEvaluacionCuestionario` | Cuestionario completo sin incompatibilidad dura | Calcula y almacena `puntaje_idoneidad`. |
| `Recibida` / `EnEvaluacionCuestionario` | Fallar filtro de compatibilidad | `Rechazada` | `puntaje_idoneidad < 70` o bloqueo de compatibilidad (`RN-03`) | Notifica motivo automático al postulante. |
| `EnEvaluacionCuestionario` | Agendar inspección de hogar | `VisitaProgramada` | `puntaje_idoneidad >= 70` y animal disponible | Asigna `evaluador_usuario_id` responsable. |
| `VisitaProgramada` | Registrar visita favorable | `Aprobada` | `VisitaDomiciliariaPrevia.resultado_visita == Aprobada` | Cambia otras solicitudes del animal a `CanceladaPorAdopcion` (`RN-04`). |
| `Aprobada` | Generar y firmar contrato | `ContratoFirmado` | Acta firmada con `hash_verificacion_qr` único generado | Crea `ContratoAdopcionResponsable` y activa seguimiento (`RF-13`). |