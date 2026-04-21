'use strict'

const cds = require('@sap/cds')
const { describe, it, before } = require('node:test')
const assert = require('node:assert/strict')

const BASE = '/odata/v4/OperationalExceptionService'

describe('OperationalExceptionService', () => {
  const app = cds.test(__dirname + '/..')

  // ── Helpers ────────────────────────────────────────────────────────────────
  const auth = (user) => ({ auth: { username: user, password: '' } })

  async function createAndActivate(fields = {}) {
    // 1. Create draft
    const { data: draft } = await app.post(`${BASE}/ExceptionCases`, {
      title: 'Test excepción',
      description: 'Descripción de prueba',
      justification: 'Justificación de prueba',
      exceptionType_code: 'DOCUMENTACION_INCOMPLETA',
      severity_code: 'MEDIUM',
      eventDate: '2026-01-15',
      impactDescription: 'Impacto moderado en el proceso',
      reporterName: 'Juan Reportador',
      reporterUnitId: 'UNIT-01',
      ...fields
    }, auth('reporter1'))

    // 2. Activate draft
    const { data: active } = await app.post(
      `${BASE}/ExceptionCases(ID=${draft.ID},IsActiveEntity=false)/OperationalExceptionService.draftActivate`,
      { SideEffectsQualifier: '' },
      auth('reporter1')
    )
    return active
  }

  // ── RF-01: Crear expediente en DRAFT ───────────────────────────────────────
  it('RF-01: crea expediente y queda en DRAFT tras activar', async () => {
    const c = await createAndActivate()
    assert.equal(c.status_code, 'DRAFT')
    assert.ok(c.caseNumber, 'caseNumber debe generarse')
    assert.match(c.caseNumber, /^EXC-\d{4}-\d{6}$/)
  })

  // ── RF-03: Bloquear envío incompleto ──────────────────────────────────────
  it('RF-03: bloquea submitCase si faltan campos obligatorios', async () => {
    // Create draft with minimal data (no eventDate, no impactDescription)
    const { data: draft } = await app.post(`${BASE}/ExceptionCases`, {
      title: 'Solo título'
    }, auth('reporter1'))

    await app.post(
      `${BASE}/ExceptionCases(ID=${draft.ID},IsActiveEntity=false)/OperationalExceptionService.draftActivate`,
      { SideEffectsQualifier: '' },
      auth('reporter1')
    )

    try {
      await app.post(
        `${BASE}/ExceptionCases(ID=${draft.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`,
        {},
        auth('reporter1')
      )
      assert.fail('Debería haber rechazado por campos incompletos')
    } catch (err) {
      const status = err.response?.status ?? err.status
      assert.ok([400, 422].includes(status), `Expected 400/422, got ${status}`)
    }
  })

  // ── RF-04: Enviar a revisión ──────────────────────────────────────────────
  it('RF-04: submitCase mueve estado a PENDING_REVIEW', async () => {
    const c = await createAndActivate()
    const { data: updated } = await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`,
      {},
      auth('reporter1')
    )
    assert.equal(updated.status_code, 'PENDING_REVIEW')
  })

  // ── RF-05: Supervisor acepta ──────────────────────────────────────────────
  it('RF-05: acceptCase mueve a ACCEPTED_FOR_REGULARIZATION', async () => {
    const c = await createAndActivate()
    await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`,
      {},
      auth('reporter1')
    )
    const { data: accepted } = await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.acceptCase`,
      { comment: 'Aprobado por Supervisor' },
      auth('supervisor1')
    )
    assert.equal(accepted.status_code, 'ACCEPTED_FOR_REGULARIZATION')
  })

  // ── RF-05: Supervisor devuelve ────────────────────────────────────────────
  it('RF-05: returnCase requiere comentario y mueve a RETURNED', async () => {
    const c = await createAndActivate()
    await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`,
      {},
      auth('reporter1')
    )

    // Sin comentario debe fallar
    try {
      await app.post(
        `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.returnCase`,
        { comment: '' },
        auth('supervisor1')
      )
      assert.fail('Debería haber exigido comentario')
    } catch (err) {
      assert.ok([400, 422].includes(err.response?.status ?? err.status))
    }

    // Con comentario debe funcionar
    const { data: returned } = await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.returnCase`,
      { comment: 'Falta documentación adicional' },
      auth('supervisor1')
    )
    assert.equal(returned.status_code, 'RETURNED')
  })

  // ── RF-05: Supervisor rechaza ────────────────────────────────────────────
  it('RF-05: rejectCase requiere comentario y mueve a REJECTED', async () => {
    const c = await createAndActivate()
    await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`,
      {},
      auth('reporter1')
    )
    const { data: rejected } = await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.rejectCase`,
      { comment: 'Excepción improcedente' },
      auth('supervisor1')
    )
    assert.equal(rejected.status_code, 'REJECTED')
  })

  // ── RF-07 + RF-08: Flujo completo hasta REGULARIZED ──────────────────────
  it('RF-07/08: flujo completo hasta REGULARIZED', async () => {
    const c = await createAndActivate()
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`, {}, auth('reporter1'))
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.acceptCase`, { comment: 'OK' }, auth('supervisor1'))
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.startRegularization`, { comment: 'Iniciando' }, auth('compliance1'))
    const { data: reg } = await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.registerRegularization`,
      { regularizationRefType: 'PO', regularizationRefId: 'PO-2026-001', comment: 'PO corregida' },
      auth('compliance1')
    )
    assert.equal(reg.status_code, 'REGULARIZED')
    assert.ok(reg.regularizedAt)
  })

  // ── RF-09: Cierre del expediente ─────────────────────────────────────────
  it('RF-09: closeCase mueve a CLOSED y requiere motivo', async () => {
    const c = await createAndActivate()
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`, {}, auth('reporter1'))
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.acceptCase`, { comment: 'OK' }, auth('supervisor1'))
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.startRegularization`, { comment: 'OK' }, auth('compliance1'))
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.registerRegularization`, { comment: 'Hecho', regularizationRefType: 'PO', regularizationRefId: 'PO-X' }, auth('compliance1'))

    // Sin motivo debe fallar
    try {
      await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.closeCase`, { comment: 'Cerrando' }, auth('compliance1'))
      assert.fail('Debería exigir motivo')
    } catch (err) {
      assert.ok([400, 422].includes(err.response?.status ?? err.status))
    }

    const { data: closed } = await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.closeCase`,
      { closureReason_code: 'REGULARIZED_IN_CORE', comment: 'Cerrado correctamente' },
      auth('compliance1')
    )
    assert.equal(closed.status_code, 'CLOSED')
  })

  // ── RF-10: Cancelar expediente ───────────────────────────────────────────
  it('RF-10: cancelCase mueve a CANCELLED', async () => {
    const c = await createAndActivate()
    const { data: cancelled } = await app.post(
      `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.cancelCase`,
      { comment: 'Error al crear' },
      auth('reporter1')
    )
    assert.equal(cancelled.status_code, 'CANCELLED')
  })

  // ── Transición inválida bloqueada ─────────────────────────────────────────
  it('bloquea transición inválida (submitCase en REJECTED)', async () => {
    const c = await createAndActivate()
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`, {}, auth('reporter1'))
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.rejectCase`, { comment: 'No válido' }, auth('supervisor1'))

    try {
      await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`, {}, auth('reporter1'))
      assert.fail('No debería permitir submitCase en REJECTED')
    } catch (err) {
      assert.equal(err.response?.status ?? err.status, 409)
    }
  })

  // ── Seguridad por rol: Reporter no puede acceptCase ──────────────────────
  it('seguridad: Reporter no puede ejecutar acceptCase (403)', async () => {
    const c = await createAndActivate()
    await app.post(`${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.submitCase`, {}, auth('reporter1'))
    try {
      await app.post(
        `${BASE}/ExceptionCases(ID=${c.ID},IsActiveEntity=true)/OperationalExceptionService.acceptCase`,
        { comment: 'Intento no autorizado' },
        auth('reporter1')
      )
      assert.fail('Reporter no debería poder aceptar')
    } catch (err) {
      assert.equal(err.response?.status ?? err.status, 403)
    }
  })

  // ── RF-15: Dashboard ─────────────────────────────────────────────────────
  it('RF-15: getDashboardSummary retorna contadores', async () => {
    const { data } = await app.get(`${BASE}/getDashboardSummary()`, auth('admin1'))
    assert.ok(typeof data.openCases === 'number')
    assert.ok(typeof data.pendingReview === 'number')
  })
})
