using { ops.exception as db } from '../db/schema';

@path: 'OperationalExceptionService'
service OperationalExceptionService @(requires: 'authenticated-user') {

  @readonly entity ExceptionTypes  as projection on db.ExceptionTypes;
  @readonly entity Severities      as projection on db.Severities;
  @readonly entity CaseStatuses    as projection on db.CaseStatuses;
  @readonly entity ClosureReasons  as projection on db.ClosureReasons;
  @readonly entity AttachmentTypes as projection on db.AttachmentTypes;
  @readonly entity DecisionTypes   as projection on db.DecisionTypes;

  @odata.draft.enabled
  entity ExceptionCases as projection on db.ExceptionCases {
    *,
    virtual canSubmit              : Boolean,
    virtual canCancel              : Boolean,
    virtual canAccept              : Boolean,
    virtual canReturn              : Boolean,
    virtual canReject              : Boolean,
    virtual canStartRegularization : Boolean,
    virtual canRegularize          : Boolean,
    virtual canClose               : Boolean
  } actions {
    action submitCase()                                          returns ExceptionCases;
    action cancelCase(comment : String(500))                    returns ExceptionCases;
    action addComment(commentText : String(2000))               returns CaseComments;

    @requires: 'Supervisor'
    action acceptCase(comment : String(1000))                   returns ExceptionCases;

    @requires: 'Supervisor'
    action returnCase(comment : String(1000))                   returns ExceptionCases;

    @requires: 'Supervisor'
    action rejectCase(comment : String(1000))                   returns ExceptionCases;

    @requires: 'Compliance'
    action startRegularization(comment : String(1000))          returns ExceptionCases;

    @requires: 'Compliance'
    action registerRegularization(
      regularizationRefType : String(20),
      regularizationRefId   : String(60),
      comment               : String(1000)
    )                                                           returns ExceptionCases;

    @requires: 'Compliance'
    action closeCase(
      closureReason_code : String(40),
      comment            : String(500)
    )                                                           returns ExceptionCases;
  };

  entity CaseDecisions     as projection on db.CaseDecisions;
  entity CaseAttachments   as projection on db.CaseAttachments;
  entity CaseComments      as projection on db.CaseComments;
  entity CorrectiveActions as projection on db.CorrectiveActions;

  @readonly
  entity CaseEventLogs     as projection on db.CaseEventLogs;

  function getMyInbox()         returns array of ExceptionCases;
  function getDashboardSummary() returns DashboardSummary;

  type DashboardSummary {
    openCases                   : Integer;
    pendingReview               : Integer;
    returnedCases               : Integer;
    acceptedForRegularization   : Integer;
    inRegularization            : Integer;
    regularized                 : Integer;
    rejected                    : Integer;
    closed                      : Integer;
    cancelled                   : Integer;
  }
}
