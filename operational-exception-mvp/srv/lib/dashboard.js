'use strict'

const cds = require('@sap/cds')

async function computeDashboard() {
  const { ExceptionCases } = cds.entities('ops.exception')

  const rows = await SELECT.from(ExceptionCases).columns('status_code')

  const counts = {
    openCases: 0,
    pendingReview: 0,
    returnedCases: 0,
    acceptedForRegularization: 0,
    inRegularization: 0,
    regularized: 0,
    rejected: 0,
    closed: 0,
    cancelled: 0,
  }

  for (const r of rows) {
    switch (r.status_code) {
      case 'DRAFT':                       counts.openCases++; break
      case 'PENDING_REVIEW':              counts.pendingReview++; break
      case 'RETURNED':                    counts.returnedCases++; break
      case 'ACCEPTED_FOR_REGULARIZATION': counts.acceptedForRegularization++; break
      case 'IN_REGULARIZATION':           counts.inRegularization++; break
      case 'REGULARIZED':                 counts.regularized++; break
      case 'REJECTED':                    counts.rejected++; break
      case 'CLOSED':                      counts.closed++; break
      case 'CANCELLED':                   counts.cancelled++; break
    }
  }

  return counts
}

module.exports = { computeDashboard }
