using OperationalExceptionService as svc from '../../srv/exception-service';

// ── Code-text bindings (must come before UI annotations) ──────────────────
annotate svc.ExceptionCases with {
  status_code        @Common.Text: status.name        @Common.TextArrangement: #TextOnly;
  severity_code      @Common.Text: severity.name      @Common.TextArrangement: #TextOnly;
  exceptionType_code @Common.Text: exceptionType.name @Common.TextArrangement: #TextOnly;
  closureReason_code @Common.Text: closureReason.name @Common.TextArrangement: #TextOnly;
  caseNumber         @Core.Computed;
  reporterId         @readonly;
  regularizedAt      @readonly;
};

// ── ExceptionCases — main List Report + Object Page ──────────────────────
annotate svc.ExceptionCases with @(
  UI.HeaderInfo : {
    TypeName       : 'Expediente de Excepción',
    TypeNamePlural : 'Expedientes de Excepción',
    Title          : { Value : title },
    Description    : { Value : caseNumber }
  },
  UI.SelectionFields : [
    status_code,
    severity_code,
    exceptionType_code,
    eventDate,
    reporterUnitId,
    reporterId
  ],
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : caseNumber,          Label : 'Nº Expediente' },
    { $Type : 'UI.DataField', Value : title,               Label : 'Título' },
    { $Type : 'UI.DataField', Value : status_code,         Label : 'Estado' },
    { $Type : 'UI.DataField', Value : severity_code,       Label : 'Severidad' },
    { $Type : 'UI.DataField', Value : exceptionType_code,  Label : 'Tipo de Excepción' },
    { $Type : 'UI.DataField', Value : eventDate,           Label : 'Fecha del Evento' },
    { $Type : 'UI.DataField', Value : reporterName,        Label : 'Reportador' },
    { $Type : 'UI.DataField', Value : reporterUnitName,    Label : 'Unidad' },
    { $Type : 'UI.DataFieldForAction',
      Action : 'OperationalExceptionService.submitCase',
      Label  : 'Enviar a Revisión',
      ![@UI.Hidden] : { $edmJson: { $Not: { $Path: 'canSubmit' } } } },
    { $Type : 'UI.DataFieldForAction',
      Action : 'OperationalExceptionService.cancelCase',
      Label  : 'Cancelar',
      ![@UI.Hidden] : { $edmJson: { $Not: { $Path: 'canCancel' } } } }
  ],
  UI.Facets : [
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Información General',
      Target : '@UI.FieldGroup#General' },
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Impacto y Contexto',
      Target : '@UI.FieldGroup#Impact' },
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Referencia Core / Regularización',
      Target : '@UI.FieldGroup#Regularization' },
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Adjuntos',
      Target : 'attachments/@UI.LineItem' },
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Comentarios',
      Target : 'comments/@UI.LineItem' },
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Decisiones',
      Target : 'decisions/@UI.LineItem' },
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Acciones Correctivas',
      Target : 'correctiveActions/@UI.LineItem' },
    { $Type  : 'UI.ReferenceFacet',
      Label  : 'Bitácora de Eventos',
      Target : 'events/@UI.LineItem' }
  ],
  UI.FieldGroup#General : {
    Label : 'Información General',
    Data  : [
      { $Type : 'UI.DataField', Value : caseNumber,          Label : 'Nº Expediente' },
      { $Type : 'UI.DataField', Value : title,               Label : 'Título' },
      { $Type : 'UI.DataField', Value : status_code,         Label : 'Estado' },
      { $Type : 'UI.DataField', Value : severity_code,       Label : 'Severidad' },
      { $Type : 'UI.DataField', Value : exceptionType_code,  Label : 'Tipo de Excepción' },
      { $Type : 'UI.DataField', Value : reporterName,        Label : 'Reportador' },
      { $Type : 'UI.DataField', Value : reporterUnitName,    Label : 'Unidad Reportadora' },
      { $Type : 'UI.DataField', Value : eventDate,           Label : 'Fecha del Evento' },
      { $Type : 'UI.DataField', Value : description,         Label : 'Descripción' },
      { $Type : 'UI.DataField', Value : justification,       Label : 'Justificación' }
    ]
  },
  UI.FieldGroup#Impact : {
    Label : 'Impacto y Contexto',
    Data  : [
      { $Type : 'UI.DataField', Value : impactDescription,    Label : 'Descripción del Impacto' },
      { $Type : 'UI.DataField', Value : affectedProcessCode,  Label : 'Código de Proceso Afectado' },
      { $Type : 'UI.DataField', Value : affectedDocumentType, Label : 'Tipo de Documento Afectado' },
      { $Type : 'UI.DataField', Value : affectedDocumentId,   Label : 'ID Documento Afectado' }
    ]
  },
  UI.FieldGroup#Regularization : {
    Label : 'Referencia Core / Regularización',
    Data  : [
      { $Type : 'UI.DataField', Value : regularizationRefType,  Label : 'Tipo de Referencia' },
      { $Type : 'UI.DataField', Value : regularizationRefId,    Label : 'ID de Referencia' },
      { $Type : 'UI.DataField', Value : regularizationComment,  Label : 'Comentario de Regularización' },
      { $Type : 'UI.DataField', Value : regularizedAt,          Label : 'Fecha de Regularización' },
      { $Type : 'UI.DataField', Value : closureReason_code,     Label : 'Motivo de Cierre' },
      { $Type : 'UI.DataField', Value : closureComment,         Label : 'Comentario de Cierre' }
    ]
  }
);

// ── Action availability (per-instance virtual fields) ─────────────────────
annotate svc.ExceptionCases with actions {
  submitCase              @(Core.OperationAvailable: canSubmit);
  cancelCase              @(Core.OperationAvailable: canCancel);
  acceptCase              @(Core.OperationAvailable: canAccept);
  returnCase              @(Core.OperationAvailable: canReturn);
  rejectCase              @(Core.OperationAvailable: canReject);
  startRegularization     @(Core.OperationAvailable: canStartRegularization);
  registerRegularization  @(Core.OperationAvailable: canRegularize);
  closeCase               @(Core.OperationAvailable: canClose);
};

// ── CaseAttachments ───────────────────────────────────────────────────────
annotate svc.CaseAttachments with @(
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : attachmentType_code, Label : 'Tipo' },
    { $Type : 'UI.DataField', Value : fileName,            Label : 'Nombre de Archivo' },
    { $Type : 'UI.DataField', Value : mimeType,            Label : 'MIME' },
    { $Type : 'UI.DataField', Value : storageReference,    Label : 'Referencia de Almacenamiento' }
  ]
);

// ── CaseComments ──────────────────────────────────────────────────────────
annotate svc.CaseComments with @(
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : createdAt,      Label : 'Fecha' },
    { $Type : 'UI.DataField', Value : authorRoleCode, Label : 'Rol' },
    { $Type : 'UI.DataField', Value : commentText,    Label : 'Comentario' }
  ]
);

// ── CaseDecisions ─────────────────────────────────────────────────────────
annotate svc.CaseDecisions with @(
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : createdAt,     Label : 'Fecha' },
    { $Type : 'UI.DataField', Value : stageCode,     Label : 'Etapa' },
    { $Type : 'UI.DataField', Value : decision_code, Label : 'Decisión' },
    { $Type : 'UI.DataField', Value : decidedByName, Label : 'Decidido por' },
    { $Type : 'UI.DataField', Value : comment,       Label : 'Comentario' }
  ]
);

// ── CorrectiveActions ─────────────────────────────────────────────────────
annotate svc.CorrectiveActions with @(
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : actionText,   Label : 'Acción' },
    { $Type : 'UI.DataField', Value : ownerName,    Label : 'Responsable' },
    { $Type : 'UI.DataField', Value : dueDate,      Label : 'Fecha Límite' },
    { $Type : 'UI.DataField', Value : statusCode,   Label : 'Estado' },
    { $Type : 'UI.DataField', Value : completedAt,  Label : 'Completada el' }
  ]
);

// ── CaseEventLogs ─────────────────────────────────────────────────────────
annotate svc.CaseEventLogs with @(
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : createdAt,     Label : 'Fecha/Hora' },
    { $Type : 'UI.DataField', Value : eventTypeCode, Label : 'Tipo de Evento' },
    { $Type : 'UI.DataField', Value : actorName,     Label : 'Actor' },
    { $Type : 'UI.DataField', Value : oldStatusCode, Label : 'Estado Anterior' },
    { $Type : 'UI.DataField', Value : newStatusCode, Label : 'Estado Nuevo' },
    { $Type : 'UI.DataField', Value : narrative,     Label : 'Narrativa' }
  ]
);
