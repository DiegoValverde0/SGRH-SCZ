# Documento de Requerimientos de Producto (PRD) — SGRH-SCZ

- **Proyecto:** Sistema Integral de Gestión de Refugios de Animales, Hogares Temporales y Adopciones con Seguimiento (`SGRH-SCZ`)
- **Ubicación:** Santa Cruz de la Sierra, Bolivia
- **Autor:** Diego Alexander Valverde Ribera
- **Asignatura:** Programación IV — Universidad Privada Domingo Savio (UPDS)
- **Versión:** 1.1 (2026 — Dominio y Backend API con Patrón Strategy implementados)

---

## 1. Visión General y Problema a Resolver

### 1.1 Contexto y Problemática
Las redes de rescate y refugios de animales en Santa Cruz de la Sierra operan habitualmente mediante grupos informales de mensajería instantánea y hojas de cálculo dispersas. Esta fragmentación administrativa limita la capacidad de respuesta ante emergencias en vía pública y provoca cuatro fallos operativos críticos:

1. **Saturación y falta de trazabilidad en hogares de paso:** Se desconoce en tiempo real qué voluntario dispone de cupo libre, si su vivienda admite animales sin esterilizar o en período de cuarentena, y cuándo vence el plazo comprometido de una estadía temporal.
2. **Adopciones sin validación sanitaria completa:** Se formalizan entregas de animales sin esquema mínimo de vacunación o sin compromiso verificable de esterilización, perpetuando riesgos zoonóticos y el abandono reincidente.
3. **Asignaciones incompatibles entre perfil conductual y entorno:** Se aprueban solicitudes de adopción sin cruzar rigurosamente el temperamento del animal (nivel de energía, tolerancia a niños u otras mascotas) con las condiciones físicas reales del hogar del postulante.
4. **Ausencia de seguimiento post-adopción estructurado:** Tras la entrega del animal, no existen hitos programados de verificación ni protocolos formales que respalden una revocatoria legal y operativa ante maltrato o incumplimiento de contrato.

### 1.2 Propuesta de Valor
`SGRH-SCZ` centraliza el ciclo de vida completo de cada animal rescatado, desde el reporte inicial en vía pública hasta el cierre formal del seguimiento post-adopción a los 180 días. Incorpora candados lógicos automatizados que impiden errores humanos en habilitaciones sanitarias, asignaciones de hogares temporales y aprobación de contratos responsables, garantizando transparencia operativa y auditabilidad integral.

### 1.3 Objetivos y Métricas de Éxito (KPIs)
- **Trazabilidad del 100 %:** Todo animal ingresado cuenta con un código correlativo único (`SCZ-YYYY-NNNN`), ficha biométrica de identificación y un registro histórico inmutable de ubicaciones, intervenciones clínicas y responsables asignados.
- **Cero adopciones sin alta médica:** El `0 %` de los contratos de adopción se emiten sin una certificación veterinaria previa de vacunas base y esterilización realizada (o exención etaria fundamentada con fecha compromiso).
- **Control de ocupación en tiempo real:** Visibilidad inmediata de cupos ocupados y disponibles por especie y condición sanitaria en toda la red de hogares temporales activos.
- **Cumplimiento de seguimiento ≥ 85 %:** Ejecución puntual de inspecciones y verificaciones post-adopción a los 30, 90 y 180 días mediante recordatorios y alertas tempranas automatizadas.

---

## 2. Alcance del Producto

### 2.1 Incluido en la Versión 1.0 (In-Scope)
1. **Módulo 1 — Rescate e Ingreso:** Registro georreferenciado de reportes de rescate en Santa Cruz de la Sierra, ficha biométrica y fotográfica, evaluación conductual estandarizada e historial auditable de transiciones de estado.
2. **Módulo 2 — Hogares Temporales:** Gestión de voluntarios acreditados, cálculo dinámico de capacidad por tamaño y especie, asignaciones con fecha límite, bitácora diaria de cuidados y flujo prioritario de solicitudes de relevo.
3. **Módulo 3 — Protocolo Sanitario:** Catálogo paramétrico de protocolos por especie y edad, registro de vacunas y desparasitaciones, control de cirugías de esterilización y emisión del `AltaMedicaAdopcion`.
4. **Módulo 4 — Proceso de Adopción:** Postulaciones digitales, cuestionario de idoneidad con motor de puntuación automática (0–100 pts), registro de visita domiciliaria previa y generación de contrato PDF con código QR verificable.
5. **Módulo 5 — Seguimiento y Protección:** Calendario automático de visitas post-adopción (30, 90 y 180 días), actas de verificación periódica, alertas de riesgo de bienestar animal y gestión formal de expedientes de revocatoria y rescate.

### 2.2 Fuera de Alcance (Out-of-Scope v1.0)
- Pasarelas de pago en línea para recaudación de donaciones monetarias o apadrinamientos financieros.
- Facturación electrónica comercial de servicios veterinarios externos.
- Aplicaciones móviles nativas independientes (se provee una aplicación web completamente responsiva).

---

## 3. Perfiles de Usuario y Matriz de Permisos (RBAC)

| Rol del Sistema | Responsabilidad Principal | Permisos Clave |
| :--- | :--- | :--- |
| **Administrador del Refugio** | Gobernanza general, configuración de protocolos, parámetros de evaluación y auditoría integral. | Control total sobre catálogos, gestión de usuarios, anulación de estados excepcionales y reportes gerenciales. |
| **Coordinador de Rescates y Hogares** | Gestión operativa de ingresos desde vía pública, asignación de hogares temporales y relevos. | Crear y editar rescates, evaluar hogares de paso, asignar animales y gestionar solicitudes de relevo. |
| **Médico Veterinario Aliado** | Ejecución clínica, control sanitario y certificación de aptitud física para adopción. | Registrar vacunas, tratamientos y esterilizaciones; emitir o revocar el `AltaMedicaAdopcion`. |
| **Evaluador de Adopciones** | Análisis de postulantes, ejecución de visitas domiciliarias y formalización de contratos. | Revisar cuestionarios, registrar visitas previas, aprobar o rechazar solicitudes y generar contratos. |
| **Voluntario Hogar Temporal** | Cuidado diario del animal en tránsito y reporte oportuno de novedades clínicas o conductuales. | Actualizar disponibilidad de cupos, registrar entradas en `BitacoraCuidadoHogar` y solicitar relevo. |
| **Postulante / Adoptante** | Solicitud de adopción responsable y consulta de seguimiento post-adopción. | Crear solicitudes propias, completar su cuestionario (`perfil Estandar`), consultar estado, verificar contrato QR público y consultar hitos propios *(la calificación final y el cierre del contrato quedan reservados a roles operativos con `REGISTRAR_SEGUIMIENTO`)*. |

---

## 4. Flujos Principales de Usuario (User Journeys)

### Journey 1: Del Rescate en Calle al Hogar Temporal
1. Un coordinador registra un `ReporteRescate` especificando zona o anillo en Santa Cruz de la Sierra, condición física inicial y evidencia fotográfica, creando simultáneamente el expediente `AnimalRescatado` en estado `EnCuarentena`.
2. Dentro de las primeras 48 horas se completan la `FichaIdentificacion` y la `EvaluacionConductual` (sociabilidad con perros, gatos, niños y nivel de energía).
3. El motor de asignación filtra automáticamente los registros de `VoluntarioHogarPaso` activos que satisfagan dos condiciones simultáneas: `cupos_disponibles >= 1` y `acepta_cuarentena == true` (si aplica).
4. Al confirmarse la `AsignacionHogarTemporal`, el sistema decrementa transaccionalmente el cupo disponible del voluntario.

### Journey 2: Habilitación Sanitaria (Candado Clínico)
1. El `MedicoVeterinarioAliado` consulta los protocolos pendientes del animal según su especie y edad estimada (`ProtocoloSanitarioEspecie`).
2. Registra cada dosis aplicada en `AplicacionVacunaTratamiento` y documenta la intervención quirúrgica en `RegistroEsterilizacion`.
3. Una vez verificados todos los hitos obligatorios, el facultativo emite el `AltaMedicaAdopcion`.
4. Como efecto inmediato de esta transición, el estado del animal cambia automáticamente a `ListoParaAdopcion` y su perfil queda publicado en el catálogo de adopciones.

### Journey 3: Evaluación, Contrato QR y Seguimiento Post-Adopción
1. Un `PostulanteAdoptante` completa el `CuestionarioEvaluacion` asociado a un animal disponible.
2. El motor de idoneidad calcula un puntaje ponderado entre `0` y `100` puntos y verifica restricciones duras (ej. cerramiento perimetral si el animal lo requiere).
3. Si supera el umbral mínimo de `70` puntos, un evaluador programa y registra la `VisitaDomiciliariaPrevia`.
4. Tras aprobarse la solicitud, el resto de postulaciones activas sobre ese mismo ejemplar pasan automáticamente al estado `CanceladaPorAdopcion`.
5. Se genera el `ContratoAdopcionResponsable` en PDF con código QR único y se programan automáticamente tres hitos obligatorios en `CalendarioSeguimiento` a los `30`, `90` y `180` días.

---

## 5. Reglas de Negocio Críticas (Invariantes)

- **RN-01 (Candado Sanitario Inviolable):** Ningún `AnimalRescatado` puede transicionar al estado `ListoParaAdopcion` ni vincularse a una `SolicitudAdopcion` aprobada si no posee un registro vigente en `AltaMedicaAdopcion`. Para cachorros menores de 4 meses, el veterinario debe registrar explícitamente una exención etaria (`ExentoPorEdad`) junto con una fecha compromiso de esterilización diferida exigible.
- **RN-02 (Control de Capacidad y Cuarentena):** Un `VoluntarioHogarPaso` no puede albergar una cantidad de animales superior a su `capacidad_maxima_total` definida en `CapacidadHogar`. Si el hogar mantiene animales sin esquema de vacunación completo, queda bloqueado para recibir nuevos ingresos salvo que declare disponibilidad de aislamiento físico separado.
- **RN-03 (Motor de Compatibilidad Hogar-Animal):** Si `EvaluacionConductual` establece `requiere_patio_cerrado == true` o `apto_con_ninos == false`, el sistema clasifica automáticamente como `Rechazada` por incompatibilidad toda solicitud cuyo cuestionario declare vivienda sin cerramiento perimetral (`tiene_cerramiento == false`) o convivencia con menores de edad (`hay_ninos_menores == true`).
- **RN-04 (Exclusividad de Adjudicación):** Un animal solo puede mantener una `SolicitudAdopcion` en estado `Aprobada` o `ContratoFirmado` de manera simultánea. La aprobación ejecuta una transacción atómica que bloquea el expediente del animal y cierra automáticamente las demás postulaciones activas (`CanceladaPorAdopcion`).
- **RN-05 (Escalamiento por Incumplimiento de Seguimiento):** Si un registro de `CalendarioSeguimiento` supera en más de 7 días calendario su fecha programada sin evidencia reportada, o si el evaluador califica la visita post-adopción con resultado `Deficiente` o `Critico`, el sistema dispara automáticamente una `AlertaRiesgoBienestar` de severidad alta y habilita la apertura de un `ExpedienteRevocatoriaRescate`.

---

## 6. Documentación Relacionada
- **Historias de usuario y casos de uso detallados (`HU-01`..`HU-21`, `CU-01`..`CU-21`):** [08-CASOS-DE-USO-E-HISTORIAS-USUARIO.md](08-CASOS-DE-USO-E-HISTORIAS-USUARIO.md)
- **Especificación SRS y FSM:** [02-SRS.md](02-SRS.md)
- **Catálogo de módulos y endpoints REST:** [07-MODULOS-Y-API.md](07-MODULOS-Y-API.md)
- **Patrón de diseño Strategy (10 familias backend + 2 registros UI):** [06-PATRON-STRATEGY.md](06-PATRON-STRATEGY.md)
