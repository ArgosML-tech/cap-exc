# Regularización de Excepciones Operativas — MVP

Aplicación CAP para registrar, revisar, regularizar y cerrar expedientes de excepción operativa. Sustituye el flujo actual por correo/Excel con trazabilidad completa, decisiones formales y bitácora auditable.

---

## Contenido

- [Descripción](#descripción)
- [Arquitectura](#arquitectura)
- [Inicio rápido](#inicio-rápido)
- [Roles y usuarios de prueba](#roles-y-usuarios-de-prueba)
- [Flujo de estados](#flujo-de-estados)
- [Acciones de negocio](#acciones-de-negocio)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Tests](#tests)
- [Validación del frontend](#validación-del-frontend)

---

## Descripción

El MVP cubre el ciclo completo de un expediente de excepción operativa:

1. El **Reportador** crea el expediente en borrador y lo envía a revisión.
2. El **Supervisor** acepta, devuelve o rechaza el expediente.
3. **Control Interno / Compliance** gestiona la regularización y cierra el expediente.
4. El **Auditor** tiene acceso de solo lectura a todo el histórico.

Todo queda auditado: decisiones, comentarios, adjuntos, acciones correctivas y bitácora de eventos.

---

## Arquitectura

```
db/schema.cds                  ← Modelo de dominio (namespace ops.exception)
srv/exception-service.cds      ← Contrato OData (acciones, funciones, restricciones)
srv/exception-service.js       ← Handler principal
srv/lib/transitions.js         ← Máquina de estados
srv/lib/validations.js         ← Reglas de negocio
srv/lib/dashboard.js           ← Cálculo de dashboard
app/exception-regularization-ui/
  annotations.cds              ← Anotaciones UI (LineItem, Facets, FieldGroups)
  webapp/manifest.json         ← Routing FE (List Report + Object Page)
  webapp/Component.js          ← AppComponent
test/exception.test.js         ← Tests de integración (12 escenarios)
```

**Stack:** `@sap/cds@9` · `@cap-js/sqlite@^2` · Fiori Elements 1.120+ · Playwright 1.59

---

## Inicio rápido

```bash
# 1. Instalar dependencias
npm install

# 2. Desplegar schema en SQLite (solo la primera vez)
npx cds deploy --to sqlite

# 3. Arrancar servidor de desarrollo
npm run watch
```

La aplicación queda disponible en:

- **Fiori Elements (recomendado):** `http://localhost:4004/$fiori-preview/OperationalExceptionService/ExceptionCases#preview-app`
- **Welcome page CAP:** `http://localhost:4004`

> Para acceder, introduce cualquier usuario de la tabla de abajo cuando el navegador pida credenciales. La contraseña siempre es vacía.

---

## Roles y usuarios de prueba

| Usuario | Roles | Puede hacer |
|---|---|---|
| `reporter1` | Reporter | Crear, editar borrador, enviar, cancelar, comentar |
| `supervisor1` | Supervisor | Aceptar, devolver, rechazar |
| `compliance1` | Compliance | Iniciar regularización, registrarla, cerrar |
| `auditor1` | Auditor | Solo lectura |
| `admin1` | Todos | Acceso completo |

---

## Flujo de estados

```
DRAFT ──────────────────────► submitCase ──► PENDING_REVIEW
  │                                               │
  └──► cancelCase ──► CANCELLED        ┌──────────┼──────────┐
                                        ▼          ▼          ▼
RETURNED ◄── returnCase ────────── returnCase  rejectCase  acceptCase
  │                                              │          │
  └──► submitCase ──► PENDING_REVIEW      REJECTED    ACCEPTED_FOR_REGULARIZATION
                                                            │
                                                     startRegularization
                                                            │
                                                    IN_REGULARIZATION
                                                            │
                                                  registerRegularization
                                                            │
                                                       REGULARIZED
                                                            │
                                                        closeCase
                                                            │
                                                          CLOSED
```

**Estados terminales:** `REJECTED`, `CLOSED`, `CANCELLED` — no admiten modificaciones.

---

## Acciones de negocio

| Acción | Rol requerido | Estado origen | Estado destino |
|---|---|---|---|
| `submitCase` | Cualquier autenticado | DRAFT, RETURNED | PENDING_REVIEW |
| `cancelCase` | Reporter | DRAFT, RETURNED | CANCELLED |
| `addComment` | Cualquier autenticado | Cualquiera | — |
| `acceptCase` | Supervisor | PENDING_REVIEW | ACCEPTED_FOR_REGULARIZATION |
| `returnCase` | Supervisor | PENDING_REVIEW | RETURNED |
| `rejectCase` | Supervisor | PENDING_REVIEW | REJECTED |
| `startRegularization` | Compliance | ACCEPTED_FOR_REGULARIZATION | IN_REGULARIZATION |
| `registerRegularization` | Compliance | IN_REGULARIZATION | REGULARIZED |
| `closeCase` | Compliance | REGULARIZED | CLOSED |

**Funciones unbound:**

| Función | Descripción |
|---|---|
| `getMyInbox()` | Devuelve los expedientes pendientes según el rol del usuario |
| `getDashboardSummary()` | Contadores por estado para el dashboard |

---

## Estructura del proyecto

```
operational-exception-mvp/
├── db/
│   ├── schema.cds                         ← Entidades del dominio
│   └── data/
│       ├── ops.exception-ExceptionTypes.csv
│       ├── ops.exception-Severities.csv
│       ├── ops.exception-CaseStatuses.csv
│       ├── ops.exception-ClosureReasons.csv
│       ├── ops.exception-AttachmentTypes.csv
│       └── ops.exception-DecisionTypes.csv
├── srv/
│   ├── exception-service.cds              ← Contrato OData
│   ├── exception-service.js               ← Handler principal
│   └── lib/
│       ├── transitions.js                 ← Máquina de estados
│       ├── validations.js                 ← Reglas de negocio
│       └── dashboard.js                   ← Dashboard
├── app/
│   └── exception-regularization-ui/
│       ├── annotations.cds                ← Anotaciones UI
│       └── webapp/
│           ├── manifest.json
│           ├── Component.js
│           ├── index.html
│           └── i18n/i18n.properties
├── test/
│   └── exception.test.js                  ← 12 tests de integración
├── .cdsrc.json
├── package.json
└── build-log.md
```

---

## Tests

```bash
# Ejecutar todos los tests
npm test
```

**Cobertura:**

| Test | RF |
|---|---|
| Crea expediente y queda en DRAFT tras activar | RF-01 |
| Bloquea submitCase si faltan campos obligatorios | RF-03 |
| submitCase mueve a PENDING_REVIEW | RF-04 |
| acceptCase mueve a ACCEPTED_FOR_REGULARIZATION | RF-05 |
| returnCase exige comentario y mueve a RETURNED | RF-05 |
| rejectCase exige comentario y mueve a REJECTED | RF-05 |
| Flujo completo hasta REGULARIZED | RF-07/08 |
| closeCase mueve a CLOSED y exige motivo | RF-09 |
| cancelCase mueve a CANCELLED | RF-10 |
| Bloquea transición inválida (submitCase en REJECTED) | RB-05 |
| Reporter no puede ejecutar acceptCase (403) | RB-09 |
| getDashboardSummary retorna contadores | RF-15 |

---

## Validación del frontend

```bash
# Paso 1 — Validación estática (sin servidor)
node ../../scripts/validate-metadata.js \
  --project-dir . \
  --service OperationalExceptionService \
  --entities ExceptionCases \
  --draft

# Paso 2 — Validación $metadata (con servidor corriendo)
npx cds watch &
node ../../scripts/validate-metadata.js \
  --project-dir . \
  --service OperationalExceptionService \
  --entities ExceptionCases \
  --port 4004 --draft \
  --credentials "admin1:"

# Paso 3 — Validación visual Playwright
node ../../scripts/validate-fe.js \
  --port 4004 \
  --service OperationalExceptionService \
  --entity ExceptionCases \
  --screenshot
```

**Resultado de build:** Paso 1: 11/11 · Paso 2: 18/18 · Paso 3: 6/6
