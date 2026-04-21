namespace ops.exception;

using { cuid, managed } from '@sap/cds/common';

// Custom catalog base — sap.common.CodeList only allows String(11) keys,
// codes like ACCEPTED_FOR_REGULARIZATION need String(40)
aspect CatalogBase {
  key code : String(40);
      name : String(150);
      active : Boolean default true;
}

entity ExceptionTypes : CatalogBase {
  requiresEvidence : Boolean default false;
}

entity Severities : CatalogBase {
  sortOrder : Integer;
}

entity CaseStatuses : CatalogBase {
  isTerminal : Boolean default false;
}

entity ClosureReasons : CatalogBase {}

entity AttachmentTypes : CatalogBase {}

entity DecisionTypes : CatalogBase {}

@odata.draft.enabled
entity ExceptionCases : cuid, managed {
  @readonly
  caseNumber           : String(30);

  title                : String(140);
  description          : LargeString;
  justification        : LargeString;

  reporterId           : String(80);
  reporterName         : String(120);
  reporterUnitId       : String(80);
  reporterUnitName     : String(120);

  exceptionType        : Association to ExceptionTypes;
  severity             : Association to Severities;
  status               : Association to CaseStatuses;

  eventDate            : Date;
  impactDescription    : LargeString;

  affectedProcessCode  : String(40);
  affectedDocumentType : String(20);
  affectedDocumentId   : String(60);

  regularizationRefType : String(20);
  regularizationRefId   : String(60);
  regularizationComment : String(1000);
  regularizedAt         : Timestamp;

  closureReason        : Association to ClosureReasons;
  closureComment       : String(500);

  decisions            : Composition of many CaseDecisions
                         on decisions.caseRef = $self;
  attachments          : Composition of many CaseAttachments
                         on attachments.caseRef = $self;
  comments             : Composition of many CaseComments
                         on comments.caseRef = $self;
  correctiveActions    : Composition of many CorrectiveActions
                         on correctiveActions.caseRef = $self;
  events               : Composition of many CaseEventLogs
                         on events.caseRef = $self;
}

entity CaseDecisions : cuid, managed {
  caseRef        : Association to ExceptionCases not null;
  stageCode      : String(40);
  decision       : Association to DecisionTypes;
  decidedById    : String(80);
  decidedByName  : String(120);
  comment        : String(1000);
}

entity CaseAttachments : cuid, managed {
  caseRef          : Association to ExceptionCases not null;
  attachmentType   : Association to AttachmentTypes;
  fileName         : String(255);
  mimeType         : String(100);
  storageReference : String(500);
}

entity CaseComments : cuid, managed {
  caseRef         : Association to ExceptionCases not null;
  authorRoleCode  : String(40);
  commentText     : String(2000);
}

entity CorrectiveActions : cuid, managed {
  caseRef             : Association to ExceptionCases not null;
  actionText          : String(1000);
  ownerId             : String(80);
  ownerName           : String(120);
  dueDate             : Date;
  completedAt         : Timestamp;
  completionComment   : String(1000);
  statusCode          : String(30);
}

entity CaseEventLogs : cuid, managed {
  caseRef        : Association to ExceptionCases not null;
  eventTypeCode  : String(50);
  actorId        : String(80);
  actorName      : String(120);
  oldStatusCode  : String(40);
  newStatusCode  : String(40);
  narrative      : String(2000);
}
