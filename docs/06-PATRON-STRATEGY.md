# Guía Técnica del Patrón de Diseño Strategy — SGRH-SCZ

- **Proyecto:** SGRH-SCZ (NestJS 11 + Next.js 16 + `@sgrh/domain` + Drizzle ORM + PostgreSQL 15)
- **Patrón Principal:** **Strategy** (GoF — Comportamiento) + **Registry / Dependency Injection**
- **Alcance:** **10 familias de estrategias** en dominio/backend + **2 registros de estrategias** en la interfaz web `apps/web` (reutilizando `StrategyRegistry`)
- **Principios SOLID Reforzados:** Responsabilidad Única (**SRP**), Abierto/Cerrado (**OCP**) e Inversión de Dependencias (**DIP**)

---

## 1. ¿Por qué Strategy en `SGRH-SCZ`?

Las reglas de negocio del refugio varían según múltiples ejes independientes: rol del usuario, urgencia del rescate, estado de la FSM, criterio de elegibilidad y ranking de hogares temporales, estado de esterilización, especie del animal, perfil de scoring de adopción, origen de alerta de bienestar y esquema de hitos post-adopción.

Sin un patrón de comportamiento, los servicios terminarían concentrando bloques rígidos de `switch` / `if-else` difíciles de probar y mantener. Con **Strategy**:
1. Cada política vive en su propia clase pequeña y cohesiva (**SRP**).
2. Agregar un nuevo criterio o perfil solo requiere crear una nueva estrategia y registrarla en su `StrategyRegistry` (**OCP**), sin tocar los servicios existentes.
3. NestJS inyecta los contextos mediante tokens `Symbol` (`StrategiesModule`), permitiendo sustituir estrategias en pruebas unitarias o E2E con `overrideProvider` (**DIP**).
4. La capa [`@sgrh/domain`](../packages/domain/src/) permanece **100 % pura** (cero imports de NestJS, Drizzle o `pg`).

---

## 2. Diagrama de Clases (Núcleo y Ejemplo de Familia)

```mermaid
classDiagram
    class NamedStrategy~TKey~ {
        <<interface>>
        +readonly key: TKey
    }

    class StrategyRegistry~TKey, TStrategy~ {
        -strategies: Map~TKey, TStrategy~
        +register(strategy: TStrategy): this
        +resolve(key: TKey): TStrategy
        +has(key: string): boolean
        +listKeys(): TKey[]
        +getAll(): TStrategy[]
    }

    class EsterilizacionPolicyStrategy {
        <<interface>>
        +validate(input: ValidacionEsterilizacionInput): string[]
    }

    class EsterilizacionRealizadaStrategy {
        +key = "Realizada"
        +validate(input): string[]
    }

    class ExentoPorEdadStrategy {
        +key = "ExentoPorEdad"
        +validate(input): string[]
    }

    class ExentoPorSaludStrategy {
        +key = "ExentoPorSalud"
        +validate(input): string[]
    }

    class EsterilizacionPolicyContext {
        +validate(edadMeses, registro): string[]
    }

    NamedStrategy <|-- EsterilizacionPolicyStrategy
    EsterilizacionPolicyStrategy <|.. EsterilizacionRealizadaStrategy
    EsterilizacionPolicyStrategy <|.. ExentoPorEdadStrategy
    EsterilizacionPolicyStrategy <|.. ExentoPorSaludStrategy
    StrategyRegistry <|-- EsterilizacionPolicyContext
    EsterilizacionPolicyContext o-- EsterilizacionPolicyStrategy
```

---

## 3. Flujo de Ejecución en NestJS (Request HTTP → Strategy)

```mermaid
sequenceDiagram
    participant C as Cliente HTTP
    participant AG as AuthGuard (JWT HS256)
    participant RG as RolesGuard (RBAC_CONTEXT)
    participant CT as Controlador REST
    participant SV as Servicio de Aplicación
    participant ST as Contexto Strategy (DI Token)
    participant DB as PostgreSQL 15 (Drizzle)

    C->>AG: POST /api/animales/:id/alta-medica (Bearer token)
    AG->>RG: Usuario autenticado (request.user)
    RG->>ST: rbacContext.assertAllowed(rol, EMITIR_ALTA_MEDICA)
    alt Rol no autorizado
        ST-->>C: ForbiddenRoleError (HTTP 403)
    end
    RG->>CT: Permitido
    CT->>SV: emitirAltaMedica(id, body, user)
    SV->>DB: Cargar protocolo, vacunas y esterilización
    SV->>ST: protocoloEspecieContext + esterilizacionPolicyContext
    alt Regla RN-01 incumplida
        ST-->>C: DomainValidationError (HTTP 422)
    end
    SV->>DB: TX ACID: insert alta_medica + update animal (version+1) + insert historial
    DB-->>C: HTTP 201 Created
```

---

## 4. Detalle de Reglas por Cada Una de las 10 Familias Strategy

1. **Seguridad / RBAC (`rbac.strategies.ts` — `23` acciones):**
   - `SoloVeterinarioPolicyStrategy` → `[MedicoVeterinarioAliado]` en `REGISTRAR_VACUNA`, `REGISTRAR_ESTERILIZACION`, `EMITIR_ALTA_MEDICA`, `REVOCAR_ALTA_MEDICA`.
   - `OperativoRefugioPolicyStrategy` → `[AdministradorRefugio, CoordinadorRescatesHogares]` en `CREAR_RESCATE`, `ASIGNAR_HOGAR_TEMPORAL`, `ABRIR_REVOCATORIA`, **`GESTIONAR_CATALOGOS`**.
   - `CuidadoHogarPolicyStrategy` → `[AdministradorRefugio, CoordinadorRescatesHogares, VoluntarioHogarTemporal]` en `REGISTRAR_BITACORA_HOGAR`, `SOLICITAR_RELEVO_HOGAR`.
   - `EvaluacionAdopcionPolicyStrategy` → `[AdministradorRefugio, EvaluadorAdopciones]` en `EVALUAR_SOLICITUD`, `REGISTRAR_VISITA_DOMICILIARIA`, `APROBAR_SOLICITUD`, `GENERAR_CONTRATO`.
   - `SeguimientoPolicyStrategy` → `[AdministradorRefugio, EvaluadorAdopciones, CoordinadorRescatesHogares]` en `REGISTRAR_SEGUIMIENTO`.
   - `DatosPersonalesPolicyStrategy` → `[AdministradorRefugio, CoordinadorRescatesHogares, EvaluadorAdopciones]` en `VER_DATOS_PERSONALES` (`RNF-02`).
   - `AutoservicioPostulantePolicyStrategy` → `[PostulanteAdoptante]` en `CREAR_SOLICITUD_ADOPCION`, `ENVIAR_CUESTIONARIO_PROPIO`, `CARGAR_EVIDENCIA_SEGUIMIENTO`.
   - **5 nuevas políticas (`RoleListPolicyStrategy` / `OperativoRefugioPolicyStrategy`):**
     - `GESTIONAR_USUARIOS` → `[AdministradorRefugio]`.
     - `GESTIONAR_CATALOGOS` → `[AdministradorRefugio, CoordinadorRescatesHogares]`.
     - `VER_CATALOGO_ANIMALES` → los 6 roles autenticados (`AdministradorRefugio`, `CoordinadorRescatesHogares`, `MedicoVeterinarioAliado`, `EvaluadorAdopciones`, `VoluntarioHogarTemporal`, `PostulanteAdoptante`).
     - `LISTAR_SOLICITUDES_ADOPCION` → `[AdministradorRefugio, CoordinadorRescatesHogares, EvaluadorAdopciones, PostulanteAdoptante]` (cierra `H-02`).
     - `RETIRAR_SOLICITUD_PROPIA` → `[AdministradorRefugio, EvaluadorAdopciones, PostulanteAdoptante]`.
2. **Módulo 1 — Prioridad de Rescate (`prioridad-rescate.strategies.ts`):**
   - `Baja` (`1440 min`, nivel `1`) · `Media` (`480 min`, nivel `2`) · `Alta` (`120 min`, nivel `3`, `notificar_coordinador: true`) · `Critica` (`15 min`, nivel `4`, `notificar_coordinador: true`, `requiere_cuarentena_inmediata: true`).
3. **Módulo 1 — Guardas FSM (`transicion-animal.strategies.ts`):**
   - `EnCuarentena` (desde `Reportado`) · `EnTratamiento` (desde `EnCuarentena`: exige ficha + evaluación conductual `RF-02`; desde `Adoptado`: exige revocatoria ejecutada `RF-15`) · `ListoParaAdopcion` (alta vigente `RN-01`) · `EnProcesoAdopcion` (`1` solicitud aprobada `RN-04`) · `Adoptado` (contrato firmado) · `CerradoExitoso` (`>= 3` hitos cumplidos y `0` alertas abiertas).
4. **Módulo 2 — Elegibilidad de Hogares (`elegibilidad-hogar.strategies.ts`):**
   - `estado_activo` · `cupo_disponible` (`RN-02`) · `compatibilidad_especie` (`Perro`/`Gato`) · `cuarentena` (`EnCuarentena` → `acepta_cuarentena`) · `cachorro` (`< 4` meses → `acepta_cachorros`) · `patio_cerrado` (`requiere_patio_cerrado` → `tiene_patio_cerrado`).
5. **Módulo 2 — Ranking de Hogares (`ranking-hogar.strategies.ts`):**
   - `MayorCupoLibre` (puntaje = cupos libres) · `MismaZona` (`+100` si coincide con `zona_rescate` + cupos libres) · `PrioridadCuarentena` (si `EnCuarentena`: `+100` si acepta cuarentena; si no: `+50` a hogares no-cuarentena para reservar los de cuarentena).
6. **Módulo 3 — Esterilización (`esterilizacion.strategies.ts`):**
   - `Realizada` (exige `fecha_cirugia` válida) · `ExentoPorEdad` (`edad_estimada_meses < 4` + motivo + `fecha_compromiso_diferido`) · `ExentoPorSalud` (motivo + `fecha_compromiso_diferido`).
7. **Módulo 3 — Protocolo por Especie (`protocolo-especie.strategies.ts`):**
   - `ProtocoloPerroStrategy` y `ProtocoloGatoStrategy` filtran por `especie`/`edad_minima_meses` y excluyen `tipo_requisito === 'Esterilizacion'` del cálculo de obligatorios no quirúrgicos.
8. **Módulo 4 — Perfiles de Scoring (`scoring-adopcion.strategies.ts`):**
   - **`Estandar` (umbral `70`):** Vivienda `25`, Cerramiento `20`, Tiempo solo `25`, Presupuesto `20`, Convivencia `10`.
   - **`AltaEnergia` (umbral `75`):** Vivienda `20`, Cerramiento `25`, Tiempo solo `30`, Presupuesto `15`, Convivencia `10`.
   - **Reglas duras (`RN-03`):** `CerramientoObligatorioStrategy` (`requiere_patio_cerrado && !tiene_cerramiento`) y `AptoConNinosStrategy` (`!apto_con_ninos && hay_ninos_menores`).
9. **Módulo 5 — Alertas de Bienestar (`alerta-bienestar.strategies.ts` — 4/4 conectadas a HTTP):**
   - `AtrasoHito` (`> 7 d` → `Alta`, `> 21 d` → `Critica`) en `POST /api/seguimiento/hitos/verificar-atrasos` · `CalificacionDeficiente` (`Deficiente` → `Alta`, `Critico` → `Critica`, `Optimo`/`Aceptable` → sin alerta) en `POST /api/seguimiento/hitos/:hitoId/reporte` · `DenunciaExterna` (`Critica`) en `POST /api/seguimiento/alertas` · `IncumplimientoEsterilizacion` (`Alta`, idempotente) en `POST /api/seguimiento/verificar-esterilizaciones`. Todas devuelven `habilitar_revocatoria: true` cuando generan alerta (`RN-05`).

> **Cobertura E2E completa:** Las **10 familias Strategy** (incluyendo `DenunciaExternaAlertaStrategy` e `IncumplimientoEsterilizacionAlertaStrategy`) se encuentran actualmente **conectadas a endpoints HTTP reales** en NestJS y verificadas con `strategy-api-e2e.spec.ts` + `extended-api-e2e.spec.ts`.
10. **Módulo 5 — Calendario de Hitos (`calendario-hitos.strategies.ts`):**
    - `Estandar30_90_180` (días `30`, `90`, `180`; tolerancia `+7 d`; `VisitaPresencial`, `Videollamada`, `ReporteFotografico`) y `IntensivoCachorro` (días `15`, `60`, `120`; tolerancia `+5 d`; `VisitaPresencial`, `VisitaPresencial`, `Videollamada`), ambos devolviendo fechas UTC `YYYY-MM-DD`.

---

## 5. Estrategias UI en `apps/web` (Reutilizando `StrategyRegistry`)

El frontend `@sgrh/web` importa directamente `StrategyRegistry` y `NamedStrategy` desde `@sgrh/domain` (transpilado vía `transpilePackages: ['@sgrh/domain']`), evitando `switch`/`if-else` por rol o estado en los componentes React.

### 5.1 `RoleNavigationContext` (`apps/web/src/lib/strategies/nav.strategies.ts`)

Extiende `StrategyRegistry<RolUsuario, RoleNavigationStrategy>` mediante `forRole(rol)` y centraliza el menú visible (`ALL_NAV_ITEMS`: `panel`, `animales`, `hogares`, `adopciones`, `seguimiento`, `admin`), la ruta inicial tras `/login`, el estilo del badge de rol y las 7 banderas booleanas de capacidad visual (`canCreateRescate`, `canManageHogares`, `canOperateClinical`, `canEvaluateAdoptions`, `canGradeSeguimiento`, `canManageAdmin`, `canManageUsers`):

| Clave (`RolUsuario`) | `displayLabel` | `defaultRoute` | Ítems de Navegación Visibles | Capacidades UI Habilitadas |
| :--- | :--- | :--- | :--- | :--- |
| `AdministradorRefugio` | `Administrador` | `/` | `panel`, `animales`, `hogares`, `adopciones`, `seguimiento`, `admin` | `canCreateRescate`, `canManageHogares`, `canEvaluateAdoptions`, `canGradeSeguimiento`, `canManageAdmin`, `canManageUsers` |
| `CoordinadorRescatesHogares` | `Coordinador` | `/` | `panel`, `animales`, `hogares`, `adopciones`, `seguimiento`, `admin` | `canCreateRescate`, `canManageHogares`, `canGradeSeguimiento`, `canManageAdmin` |
| `MedicoVeterinarioAliado` | `Veterinario` | `/animales` | `animales` | `canOperateClinical` |
| `EvaluadorAdopciones` | `Evaluador` | `/` | `panel`, `animales`, `adopciones`, `seguimiento` | `canEvaluateAdoptions`, `canGradeSeguimiento` |
| `VoluntarioHogarTemporal` | `Voluntario` | `/hogares` | `animales`, `hogares` | *(solo bitácora y relevos propios en `/hogares`)* |
| `PostulanteAdoptante` | `Postulante` | `/adopciones` | `animales`, `adopciones`, `seguimiento` | *(autoservicio: postular, cuestionario propio, retiro, lectura QR/PDF)* |

> **Nota de seguridad:** Estas estrategias son exclusivamente **visuales / UX**. La autorización efectiva se ejecuta en el backend con `AuthGuard`, `RolesGuard` y `RBAC_CONTEXT` (*fail-closed*).

### 5.2 `statusBadgeRegistry` (`apps/web/src/lib/strategies/badge.strategies.ts`)

Instancia `new StrategyRegistry<string, StatusBadgeStrategy>(...)` con **`45` estrategias registradas** (`7 + 8 + 4 + 10 + 10 + 3 + 3`) mediante `makeBadge(key, label, className)` y la función `resolveBadgeStyle(status)` (consumida por `<StatusBadge />` en `UiPrimitives.tsx` y barras/steppers en `/` y `/animales/[id]`):

| Grupo / Enum | Claves Registradas | Total |
| :--- | :--- | :---: |
| `EstadoAnimal` | `Reportado`, `EnCuarentena`, `EnTratamiento`, `ListoParaAdopcion`, `EnProcesoAdopcion`, `Adoptado`, `CerradoExitoso` | `7` |
| `EstadoSolicitudAdopcion` | `Recibida`, `EnEvaluacionCuestionario`, `VisitaProgramada`, `Aprobada`, `ContratoFirmado`, `Rechazada`, `CanceladaPorAdopcion`, `Retirada` | `8` |
| `UrgenciaRescate` / `SeveridadAlerta` | `Baja`, `Media`, `Alta`, `Critica` | `4` |
| `EstadoHabilitacionHogar` / `Asignacion` / `Relevo` | `Activo`, `Pausado`, `Suspendido`, `Activa`, `Finalizada`, `Relevada`, `Pendiente`, `EnBusqueda`, `Reasignado`, `Cancelado` | `10` |
| Hitos / Alertas / Contratos | `Cumplido`, `Atrasado`, `Incumplido`, `Abierta`, `EnInvestigacion`, `Resuelta`, `EscaladaRevocatoria`, `Vigente`, `FinalizadoExitoso`, `Revocado` | `10` |
| `EstadoProcedimientoEsterilizacion` *(cerrado `H-WEB-05`)* | `Realizada`, `ExentoPorEdad`, `ExentoPorSalud` | `3` |
| `EstadoExpedienteRevocatoria` *(cerrado `H-WEB-05`)* | `Abierto`, `EnEjecucion`, `Ejecutada` | `3` |

> **Cobertura completa (`H-WEB-05` cerrado):** Todas las variantes de estado clínicas, de adopción, hogares, seguimiento, esterilización y expedientes de revocatoria cuentan con estilo semántico registrado; el fallback gris neutro queda únicamente como salvaguarda defensiva para claves desconocidas.

---

## 6. Mapa Completo de Archivos Strategy

| Módulo | Archivo de Dominio (`packages/domain/src/strategies/`) | Token DI (`apps/api/src/modules/strategies/strategy-tokens.ts`) | Consumidor NestJS |
| :--- | :--- | :--- | :--- |
| **Núcleo** | [`strategy.ts`](../packages/domain/src/strategies/strategy.ts) | — | Base de todos los contextos |
| **RBAC (`RNF-01`/`02`)** | [`rbac/rbac.strategies.ts`](../packages/domain/src/strategies/rbac/rbac.strategies.ts) | `RBAC_CONTEXT` | `RolesGuard`, `HogaresService`, `AdopcionesService` |
| **Mód. 1 — Prioridad** | [`rescate/prioridad-rescate.strategies.ts`](../packages/domain/src/strategies/rescate/prioridad-rescate.strategies.ts) | `PRIORIDAD_RESCATE_CONTEXT` | `RescatesService` |
| **Mód. 1 — Guardas FSM** | [`rescate/transicion-animal.strategies.ts`](../packages/domain/src/strategies/rescate/transicion-animal.strategies.ts) | `ANIMAL_TRANSITION_CONTEXT` | `RescatesService` |
| **Mód. 2 — Elegibilidad** | [`hogares/elegibilidad-hogar.strategies.ts`](../packages/domain/src/strategies/hogares/elegibilidad-hogar.strategies.ts) | `ELEGIBILIDAD_HOGAR_CONTEXT` | `HogaresService` |
| **Mód. 2 — Ranking** | [`hogares/ranking-hogar.strategies.ts`](../packages/domain/src/strategies/hogares/ranking-hogar.strategies.ts) | `RANKING_HOGAR_CONTEXT` | `HogaresService` |
| **Mód. 3 — Esterilización** | [`sanitario/esterilizacion.strategies.ts`](../packages/domain/src/strategies/sanitario/esterilizacion.strategies.ts) | `ESTERILIZACION_POLICY_CONTEXT` | `SanitarioService` y `validarEmisionAltaMedica` |
| **Mód. 3 — Protocolo** | [`sanitario/protocolo-especie.strategies.ts`](../packages/domain/src/strategies/sanitario/protocolo-especie.strategies.ts) | `PROTOCOLO_ESPECIE_CONTEXT` | `SanitarioService` |
| **Mód. 4 — Scoring** | [`adopcion/scoring-adopcion.strategies.ts`](../packages/domain/src/strategies/adopcion/scoring-adopcion.strategies.ts) | `PERFIL_EVALUACION_CONTEXT` | `AdopcionesService` y `evaluarCompatibilidadAdopcion` |
| **Mód. 4 — Proyección QR** | [`adopcion/contrato-qr-proyeccion.ts`](../packages/domain/src/strategies/adopcion/contrato-qr-proyeccion.ts) | — | `AdopcionesService.verificarContratoPublicoQr` |
| **Mód. 5 — Alertas** | [`seguimiento/alerta-bienestar.strategies.ts`](../packages/domain/src/strategies/seguimiento/alerta-bienestar.strategies.ts) | `ALERTA_BIENESTAR_CONTEXT` | `SeguimientoService` |
| **Mód. 5 — Calendario** | [`seguimiento/calendario-hitos.strategies.ts`](../packages/domain/src/strategies/seguimiento/calendario-hitos.strategies.ts) | `CALENDARIO_HITOS_CONTEXT` | `AdopcionesService.generarContrato` |
| **UI — Navegación RBAC** | [`apps/web/src/lib/strategies/nav.strategies.ts`](../apps/web/src/lib/strategies/nav.strategies.ts) | `roleNavigationContext` *(singleton cliente)* | `AppShell`, `LoginPage`, `DashboardPage` y vistas `(dashboard)/*` |
| **UI — Badges de Estado** | [`apps/web/src/lib/strategies/badge.strategies.ts`](../apps/web/src/lib/strategies/badge.strategies.ts) | `statusBadgeRegistry` / `resolveBadgeStyle` | `StatusBadge` (`UiPrimitives.tsx`), `DashboardPage`, `AnimalesPage`, `AnimalDetallePage` |

---

## 7. Ejemplo de Extensibilidad (Principio Abierto/Cerrado — OCP)

Para añadir un nuevo criterio de elegibilidad de hogares temporales (por ejemplo, exigir cercanía en campaña piloto) **no se modifica `HogaresService` ni las estrategias existentes**:

```ts
import { createDefaultElegibilidadHogarContext } from '@sgrh/domain';

const elegibilidad = createDefaultElegibilidadHogarContext();

elegibilidad.register({
  key: 'SoloZonaPiloto',
  check: (_animal, hogar) =>
    hogar.zona_domicilio === 'Plan 3000'
      ? null
      : 'El hogar no pertenece a la zona piloto activa.',
});

const hogaresAptos = elegibilidad.filtrarElegibles(animal, candidatos);
```

Este mismo comportamiento está cubierto de forma automatizada en [`tests/strategy-pattern.spec.ts`](../tests/strategy-pattern.spec.ts) (`8/8` tests unitarios), [`tests/api/strategy-api-e2e.spec.ts`](../tests/api/strategy-api-e2e.spec.ts) (`3/3` escenarios HTTP E2E) y [`tests/api/extended-api-e2e.spec.ts`](../tests/api/extended-api-e2e.spec.ts) (`3/3` escenarios HTTP E2E extendidos).

---

## 8. Fachadas de Compatibilidad

Las funciones de dominio previas continúan disponibles como fachadas delgadas que delegan en sus contextos Strategy para no romper consumidores ni pruebas históricas (`CP-01`..`CP-05`):
- `assertRoleAllowed` / `tienePermiso` → `defaultRbacContext`
- `validarEmisionAltaMedica` → `createDefaultEsterilizacionPolicyContext()`
- `evaluarCompatibilidadAdopcion` → `PerfilEvaluacionAdopcionContext`
- `assertTransicionAnimalConGuardas` → `AnimalTransitionContext`

---

## 9. Guía Breve de Defensa en Clase

Al presentar el repositorio frente al docente, el recorrido más claro es:
1. Mostrar [`strategy.ts`](../packages/domain/src/strategies/strategy.ts) (interfaz + registro genérico `Map` = O(1), OCP).
2. Mostrar [`esterilizacion.strategies.ts`](../packages/domain/src/strategies/sanitario/esterilizacion.strategies.ts) y [`alta-medica.rule.ts`](../packages/domain/src/rules/alta-medica.rule.ts) (antes `switch`, ahora polimorfismo puro).
3. Mostrar [`strategies.module.ts`](../apps/api/src/modules/strategies/strategies.module.ts) (cómo NestJS desacopla creación e inyección mediante tokens `Symbol`).
4. Mostrar [`nav.strategies.ts`](../apps/web/src/lib/strategies/nav.strategies.ts) y [`badge.strategies.ts`](../apps/web/src/lib/strategies/badge.strategies.ts) (reutilización de `StrategyRegistry` de `@sgrh/domain` directamente en Next.js 16).
5. Ejecutar `pnpm test --verbose` (`9/9` suites, `44/44` tests, `20,288 s`) y `pnpm web:build` (`10/10` páginas estáticas, `EXIT 0`).
