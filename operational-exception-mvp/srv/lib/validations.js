'use strict'

const SUBMIT_REQUIRED = ['title', 'description', 'justification', 'exceptionType_code',
                          'severity_code', 'eventDate', 'impactDescription']

function validateForSubmit(data, req) {
  const missing = SUBMIT_REQUIRED.filter(f => !data[f])
  if (missing.length > 0) {
    req.reject(422, `Campos obligatorios antes de enviar: ${missing.join(', ')}`)
  }
}

function validateRegularization(data, req) {
  if (!data.regularizationRefType && !data.comment) {
    req.reject(422, 'Se requiere tipo de referencia o comentario para registrar la regularización.')
  }
}

function validateClosure(closureReasonCode, req) {
  if (!closureReasonCode) {
    req.reject(422, 'El motivo de cierre es obligatorio para cerrar el expediente.')
  }
}

function validateCommentRequired(comment, actionName, req) {
  if (!comment || comment.trim() === '') {
    req.reject(422, `La acción '${actionName}' requiere un comentario obligatorio.`)
  }
}

module.exports = { validateForSubmit, validateRegularization, validateClosure, validateCommentRequired }
