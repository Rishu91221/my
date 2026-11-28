# Data Processing Agreement (template)

Status: template for counsel review. Not legal advice. Do not send to a client until a qualified lawyer has reviewed the terms for the jurisdictions involved.

Between **[Client legal name]** (the Controller) and **Nova Horizon [legal entity name]** (the Processor), effective from **[date]**.

## 1. Subject matter and duration
1.1 The Processor processes personal data on the Controller's documented instructions to deliver the services in the statement of work referenced as **[SOW reference]**.
1.2 Processing lasts for the term of that statement of work and for any retention period in clause 9.

## 2. Nature and purpose of processing
2.1 Purposes: [for example, operating the client portal, support tickets, project delivery, invoicing].
2.2 Types of personal data: [for example, names, work email addresses, phone numbers, support ticket content, project files].
2.3 Categories of data subjects: [for example, client staff, end users of the delivered product].

## 3. Obligations of the Processor
3.1 Process personal data only on documented instructions, including about transfers outside the country where it is stored.
3.2 Ensure that persons authorised to process the data are bound by confidentiality.
3.3 Implement the technical and organisational measures in Annex A.
3.4 Engage sub-processors only as listed in Annex B, and give the Controller notice of any change, with a right to object.
3.5 Assist the Controller in answering data subject requests within the time limits that apply.
3.6 Assist with security obligations, breach notification and data protection impact assessments.
3.7 Delete or return personal data at the end of the services, unless law requires retention.
3.8 Make available the information needed to demonstrate compliance and allow audits on reasonable notice.

## 4. Personal data breaches
4.1 The Processor notifies the Controller without undue delay, and within **[hours]** hours of becoming aware of a breach affecting personal data.
4.2 The notice follows the incident response procedure in `incident-response-procedure.md`.

## 5. Sub-processors
Annex B lists the sub-processors approved at signature, including hosting, email delivery, payment and messaging providers.

## 6. Liability
[Liability terms to be agreed by counsel.]

## 7. Governing law
[Governing law and courts to be agreed by counsel.]

## Annex A: Technical and organisational measures
- Encryption in transit (TLS) and encryption of personal fields at rest.
- Role-based access control enforced on the server, with step-up two-factor authentication for sensitive writes.
- Audit logs for changes to personal data.
- Tenant isolation at the database layer.
- Backups tested by restore, with a recovery time objective and a recovery point objective.
- Secrets held in the platform secret store, never in source control or logs.

## Annex B: Sub-processors
| Sub-processor | Purpose | Location | Safeguards |
|---|---|---|---|
| [Hosting provider] | Application hosting | [Region] | [Contract terms] |
| [Database provider] | Database | [Region] | [Contract terms] |
| [Email provider] | Transactional email | [Region] | [Contract terms] |
| [Payment provider] | Payments | [Region] | [Contract terms] |

## Signatures
Controller: ____________________  Name: ____________  Date: ________
Processor: ____________________  Name: ____________  Date: ________
