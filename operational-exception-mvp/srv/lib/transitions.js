'use strict'

// Valid transitions: { fromStatus: [allowedActions] }
const TRANSITIONS = {
  DRAFT:                        ['submitCase', 'cancelCase'],
  RETURNED:                     ['submitCase', 'cancelCase'],
  PENDING_REVIEW:               ['acceptCase', 'returnCase', 'rejectCase'],
  ACCEPTED_FOR_REGULARIZATION:  ['startRegularization'],
  IN_REGULARIZATION:            ['registerRegularization'],
  REGULARIZED:                  ['closeCase'],
}

const TERMINAL = ['REJECTED', 'CLOSED', 'CANCELLED']

function assertTransition(statusCode, actionName, req) {
  if (TERMINAL.includes(statusCode)) {
    req.reject(409, `El expediente está en estado terminal (${statusCode}) y no admite modificaciones.`)
  }
  const allowed = TRANSITIONS[statusCode] ?? []
  if (!allowed.includes(actionName)) {
    req.reject(409, `La acción '${actionName}' no está permitida en estado '${statusCode}'.`)
  }
}

function isTerminal(statusCode) {
  return TERMINAL.includes(statusCode)
}

module.exports = { assertTransition, isTerminal, TRANSITIONS, TERMINAL }
