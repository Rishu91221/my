# Incident response procedure

Owner: engineering lead, with the operations lead as deputy. Reviewed after every incident and at least once a year.

## 1. Definitions
- **Incident:** any event that threatens the confidentiality, integrity or availability of company or client data, or that breaks a security control.
- **Personal data breach:** an incident that leads to accidental or unlawful destruction, loss, alteration, disclosure of, or access to personal data.

## 2. Roles
- **Incident lead:** engineering lead, or the on-call engineer until the lead takes over. Coordinates the response and keeps the timeline.
- **Communications lead:** operations lead. Prepares notices to clients and, where required, regulators.
- **Legal contact:** a named lawyer, retained for notification decisions.

## 3. Steps
1. **Detect and report.** Anyone may report an incident by email to the security address or through the admin feedback form. Error alerts from the platform also start this procedure.
2. **Triage (within 1 hour).** The incident lead decides whether it is an incident and its severity: critical, high, medium or low.
3. **Contain.** Revoke affected sessions and credentials, disable affected integrations, and isolate the affected tenant or service. Keep the evidence: do not wipe logs.
4. **Assess.** Establish what data was involved, which tenants and data subjects are affected, and whether personal data was breached.
5. **Notify.** Where a personal data breach has occurred, notify the controller client without undue delay and within the time in its DPA. Notify regulators and data subjects where the law requires it, on the advice of the legal contact.
6. **Recover.** Restore service from verified backups where needed, and check the restore against the recovery time objective in the disaster recovery runbook.
7. **Learn.** Write a post-incident review within five working days: timeline, root cause, impact, what worked, and actions with owners and dates. Record the review in the audit log.

## 4. Timing commitments
- Critical: triage within 1 hour; client notice as soon as a breach is confirmed, within the DPA window.
- High: triage within 4 hours.
- Medium and low: triage within one working day.

## 5. Evidence
Keep an incident record with: the timeline, the people involved, decisions and their reasons, notices sent, and the post-incident review. Store it outside the production database.
