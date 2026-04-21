# Build log — operational-exception-mvp — 2026-04-18

> Generado automáticamente. Revisar para incorporar gaps al skill.

## Incidencias registradas

### G1 — SQLite no deployado antes de ejecutar tests
- **Fase:** 5
- **Síntoma:** `no such table: DRAFT_DraftAdministrativeData` al ejecutar tests por primera vez
- **Causa:** `cds.test()` conecta al `db.sqlite` configurado en `.cdsrc.json` pero las tablas no existen hasta ejecutar `cds deploy`
- **Solución aplicada:** `npx cds deploy --to sqlite` antes de la primera ejecución de tests
- **Candidato a documentar en:** `references/05-testing-deployment.md`

### G2 — Usuarios mocked deben estar en `cds.requires.auth.users`, no en `cds.users`
- **Fase:** 5
- **Síntoma:** `supervisor1` y `compliance1` reciben 403 al llamar acciones con `@requires: 'Supervisor'` / `@requires: 'Compliance'`
- **Causa:** En CAP 9, el auth mocked busca usuarios en `cds.requires.auth.users`. La key `cds.users` no es leída por el middleware de auth
- **Solución aplicada:** Mover definición de usuarios a `cds.requires.auth.users` en `package.json`
- **Candidato a documentar en:** `references/04-security-auth.md`

### G3 — `db.entities()` deprecated en CAP 9
- **Fase:** 4
- **Síntoma:** Warning en consola: `DEPRECATED: srv.entities() — use cds.entities() instead`
- **Causa:** La API `db.entities('namespace')` fue deprecada en CAP 9
- **Solución aplicada:** Cambiar a `cds.entities('ops.exception')` en `dashboard.js`
- **Candidato a documentar en:** `references/03-node-handlers.md`

### G4 — `validate-metadata.js` Pass 2 necesita `--credentials` cuando el servicio requiere auth
- **Fase:** 7
- **Síntoma:** Pass 2 falla aunque el servidor está corriendo — recibe 401
- **Causa:** El servicio tiene `@requires: 'authenticated-user'`, por lo que `$metadata` devuelve 401 sin credenciales
- **Solución aplicada:** Pasar `--credentials "admin1:"` al script de validación
- **Candidato a documentar en:** `references/05-testing-deployment.md`
