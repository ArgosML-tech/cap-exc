'use strict'

const cds = require('@sap/cds')
const { assertTransition } = require('./lib/transitions')
const { validateForSubmit, validateRegularization, validateClosure, validateCommentRequired } = require('./lib/validations')
const { computeDashboard } = require('./lib/dashboard')

module.exports = class OperationalExceptionService extends cds.ApplicationService {

  async init() {
    const { ExceptionCases, CaseDecisions, CaseComments, CaseEventLogs } = this.entities

    // ── Initialize new case ──────────────────────────────────────────────────
    this.before('NEW', ExceptionCases.drafts, req => {
      req.data.status_code = 'DRAFT'
      req.data.reporterId   = req.user?.id ?? 'anonymous'
      req.data.reporterName = req.user?.attr?.displayName ?? req.user?.id ?? 'anonymous'
    })

    // ── Generate caseNumber on CREATE (draftActivate) ────────────────────────
    this.before('CREATE', ExceptionCases, req => {
      if (!req.data.caseNumber) {
        const ts    = new Date()
        const year  = ts.getFullYear()
        const seq   = String(Math.floor(Math.random() * 900000) + 100000)
        req.data.caseNumber  = `EXC-${year}-${seq}`
      }
      req.data.status_code ??= 'DRAFT'
      req.data.reporterId  ??= req.user?.id ?? 'anonymous'
    })

    // ── Block edits on terminal cases ────────────────────────────────────────
    this.before('PATCH', ExceptionCases.drafts, async req => {
      const { ID } = req.data
      if (!ID) return
      const row = await SELECT.one.from(ExceptionCases, ID).columns('status_code')
      if (!row) return
      const { isTerminal } = require('./lib/transitions')
      if (isTerminal(row.status_code)) {
        req.reject(409, `El expediente está en estado terminal (${row.status_code}) y no puede modificarse.`)
      }
    })

    // ── Virtual fields for action availability ───────────────────────────────
    const setActionAvailability = (results, req) => {
      const rows = Array.isArray(results) ? results : [results]
      const isSupervisor  = req.user?.is('Supervisor') || req.user?.is('Admin')
      const isCompliance  = req.user?.is('Compliance') || req.user?.is('Admin')
      const isReporter    = req.user?.is('Reporter') || req.user?.is('Admin')
      const isAnyAuth     = isReporter || isSupervisor || isCompliance || req.user?.is('Auditor') || req.user?.is('Admin')

      for (const c of rows) {
        if (!c) continue
        const s = c.status_code ?? ''
        c.canSubmit              = isAnyAuth        && ['DRAFT', 'RETURNED'].includes(s)
        c.canCancel              = isReporter        && ['DRAFT', 'RETURNED'].includes(s)
        c.canAccept              = isSupervisor       && s === 'PENDING_REVIEW'
        c.canReturn              = isSupervisor       && s === 'PENDING_REVIEW'
        c.canReject              = isSupervisor       && s === 'PENDING_REVIEW'
        c.canStartRegularization = isCompliance       && s === 'ACCEPTED_FOR_REGULARIZATION'
        c.canRegularize          = isCompliance       && s === 'IN_REGULARIZATION'
        c.canClose               = isCompliance       && s === 'REGULARIZED'
      }
    }

    this.after('READ', ExceptionCases,        setActionAvailability)
    this.after('READ', ExceptionCases.drafts, setActionAvailability)

    // ── Helper: load case and assert transition ──────────────────────────────
    const loadCase = async (req, action) => {
      const { ID } = req.params[0]
      const c = await SELECT.one.from(ExceptionCases, ID)
      if (!c) req.reject(404, `Expediente ${ID} no encontrado.`)
      assertTransition(c.status_code, action, req)
      return c
    }

    const logEvent = async (caseId, eventType, oldStatus, newStatus, narrative, req) => {
      await INSERT.into(CaseEventLogs).entries({
        caseRef_ID    : caseId,
        eventTypeCode : eventType,
        actorId       : req.user?.id ?? 'system',
        actorName     : req.user?.attr?.displayName ?? req.user?.id ?? 'system',
        oldStatusCode : oldStatus,
        newStatusCode : newStatus,
        narrative
      })
    }

    const persistDecision = async (caseId, stage, decisionCode, comment, req) => {
      await INSERT.into(CaseDecisions).entries({
        caseRef_ID   : caseId,
        stageCode    : stage,
        decision_code: decisionCode,
        decidedById  : req.user?.id ?? 'system',
        decidedByName: req.user?.attr?.displayName ?? req.user?.id ?? 'system',
        comment
      })
    }

    const updateStatus = async (caseId, newStatus, extraFields = {}) => {
      await UPDATE(ExceptionCases, caseId).with({ status_code: newStatus, ...extraFields })
    }

    // ── submitCase ───────────────────────────────────────────────────────────
    this.on('submitCase', ExceptionCases, async req => {
      const c = await loadCase(req, 'submitCase')
      validateForSubmit(c, req)

      // Check requiresEvidence
      if (c.exceptionType_code) {
        const { ExceptionTypes, CaseAttachments } = this.entities
        const et = await SELECT.one.from(ExceptionTypes, c.exceptionType_code)
        if (et?.requiresEvidence) {
          const att = await SELECT.one.from(CaseAttachments).where({ caseRef_ID: c.ID })
          if (!att) req.reject(422, 'Este tipo de excepción requiere al menos un adjunto de evidencia.')
        }
      }

      await updateStatus(c.ID, 'PENDING_REVIEW')
      await logEvent(c.ID, 'SUBMITTED', c.status_code, 'PENDING_REVIEW', 'Expediente enviado a revisión.', req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── cancelCase ───────────────────────────────────────────────────────────
    this.on('cancelCase', ExceptionCases, async req => {
      const { comment } = req.data
      const c = await loadCase(req, 'cancelCase')
      await updateStatus(c.ID, 'CANCELLED')
      await logEvent(c.ID, 'CANCELLED', c.status_code, 'CANCELLED', comment || 'Cancelado por el reportador.', req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── addComment ───────────────────────────────────────────────────────────
    this.on('addComment', ExceptionCases, async req => {
      const { commentText } = req.data
      if (!commentText?.trim()) req.reject(422, 'El texto del comentario es obligatorio.')
      const { ID } = req.params[0]
      const comment = {
        caseRef_ID     : ID,
        authorRoleCode : req.user?.roles?.join(',') ?? 'unknown',
        commentText
      }
      await INSERT.into(CaseComments).entries(comment)
      return SELECT.one.from(CaseComments).where(comment)
    })

    // ── acceptCase (Supervisor) ──────────────────────────────────────────────
    this.on('acceptCase', ExceptionCases, async req => {
      const { comment } = req.data
      const c = await loadCase(req, 'acceptCase')
      await persistDecision(c.ID, 'REVIEW', 'ACCEPTED', comment, req)
      await updateStatus(c.ID, 'ACCEPTED_FOR_REGULARIZATION')
      await logEvent(c.ID, 'ACCEPTED', c.status_code, 'ACCEPTED_FOR_REGULARIZATION', comment || 'Aceptado para regularización.', req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── returnCase (Supervisor) ──────────────────────────────────────────────
    this.on('returnCase', ExceptionCases, async req => {
      const { comment } = req.data
      validateCommentRequired(comment, 'returnCase', req)
      const c = await loadCase(req, 'returnCase')
      await persistDecision(c.ID, 'REVIEW', 'RETURNED', comment, req)
      await updateStatus(c.ID, 'RETURNED')
      await logEvent(c.ID, 'RETURNED', c.status_code, 'RETURNED', comment, req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── rejectCase (Supervisor) ──────────────────────────────────────────────
    this.on('rejectCase', ExceptionCases, async req => {
      const { comment } = req.data
      validateCommentRequired(comment, 'rejectCase', req)
      const c = await loadCase(req, 'rejectCase')
      await persistDecision(c.ID, 'REVIEW', 'REJECTED', comment, req)
      await updateStatus(c.ID, 'REJECTED')
      await logEvent(c.ID, 'REJECTED', c.status_code, 'REJECTED', comment, req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── startRegularization (Compliance) ─────────────────────────────────────
    this.on('startRegularization', ExceptionCases, async req => {
      const { comment } = req.data
      const c = await loadCase(req, 'startRegularization')
      await updateStatus(c.ID, 'IN_REGULARIZATION')
      await logEvent(c.ID, 'REGULARIZATION_STARTED', c.status_code, 'IN_REGULARIZATION', comment || 'Proceso de regularización iniciado.', req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── registerRegularization (Compliance) ──────────────────────────────────
    this.on('registerRegularization', ExceptionCases, async req => {
      const { regularizationRefType, regularizationRefId, comment } = req.data
      validateRegularization({ regularizationRefType, comment }, req)
      const c = await loadCase(req, 'registerRegularization')
      const extra = {
        regularizationRefType : regularizationRefType ?? null,
        regularizationRefId   : regularizationRefId ?? null,
        regularizationComment : comment ?? null,
        regularizedAt         : new Date().toISOString()
      }
      await persistDecision(c.ID, 'REGULARIZATION', 'REGULARIZED', comment, req)
      await updateStatus(c.ID, 'REGULARIZED', extra)
      await logEvent(c.ID, 'REGULARIZED', c.status_code, 'REGULARIZED', comment || 'Regularización registrada.', req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── closeCase (Compliance) ────────────────────────────────────────────────
    this.on('closeCase', ExceptionCases, async req => {
      const { closureReason_code, comment } = req.data
      validateClosure(closureReason_code, req)
      const c = await loadCase(req, 'closeCase')
      await updateStatus(c.ID, 'CLOSED', { closureReason_code, closureComment: comment ?? null })
      await logEvent(c.ID, 'CLOSED', c.status_code, 'CLOSED', comment || `Cerrado. Motivo: ${closureReason_code}`, req)
      return SELECT.one.from(ExceptionCases, c.ID)
    })

    // ── getMyInbox ────────────────────────────────────────────────────────────
    this.on('getMyInbox', async req => {
      const isSupervisor = req.user?.is('Supervisor') || req.user?.is('Admin')
      const isCompliance = req.user?.is('Compliance') || req.user?.is('Admin')
      const userId = req.user?.id

      let filter
      if (isSupervisor && isCompliance) {
        filter = { status_code: { in: ['PENDING_REVIEW', 'ACCEPTED_FOR_REGULARIZATION', 'IN_REGULARIZATION', 'REGULARIZED'] } }
      } else if (isSupervisor) {
        filter = { status_code: 'PENDING_REVIEW' }
      } else if (isCompliance) {
        filter = { status_code: { in: ['ACCEPTED_FOR_REGULARIZATION', 'IN_REGULARIZATION', 'REGULARIZED'] } }
      } else {
        filter = { reporterId: userId }
      }

      return SELECT.from(ExceptionCases).where(filter)
    })

    // ── getDashboardSummary ───────────────────────────────────────────────────
    this.on('getDashboardSummary', async req => {
      return computeDashboard()
    })

    return super.init()
  }
}
