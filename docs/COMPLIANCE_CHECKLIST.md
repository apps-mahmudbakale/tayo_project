# CareHub Pro — UK Compliance & Pre-Deployment Checklist

> **Disclaimer**: Technical controls in CareHub Pro support regulatory compliance, but the application is not legally certified or regulator-approved by default. Clinical, legal, and Data Protection leads must sign off all governance items prior to live deployment.

## 1. UK GDPR & Data Protection Act 2018
- [ ] **DPIA Completed**: Covers special category care/medication data, shift-start/end staff geolocation, and decision on WebAuthn biometrics (disabled by default).
- [ ] **Data Minimisation**: Location captured only at shift start/end; HR denied access to clinical care notes; Phone entry disabled.
- [ ] **Privacy Notices Updated**: Staff notice covers shift geolocation; service user/family notice covers digital care records.
- [ ] **UK Data Residency & Article 28 Contracts**: Confirm Supabase London (`eu-west-2`) hosting and signed DPA with processors.
- [ ] **Retention & Subject Access (SAR)**: Configure retention periods in `system_settings` (default: 8 yrs care/audit, 3 yrs payroll/location) and test `gdpr-export` SAR redaction.

## 2. Care Quality Commission (CQC) & Clinical Governance
- [ ] **Regulation 17 (Good Governance)**: Contemporaneous records, late-entry flagging (>2h), void-with-reason (no silent deletes), immutable `audit_logs`.
- [ ] **Regulation 12 (Safe Care & Treatment / Medicines)**: Witnessed controlled drug & refused/not-given eMAR workflows; PRN limits sourced strictly from prescriber protocols.
- [ ] **Regulation 18 & 20 (Notifications & Duty of Candour)**: High/Critical incident escalation and non-deletable complaints log.
- [ ] **Clinical Sign-Off**: Activity types, concern levels, and follow-up options reviewed by clinical lead.

## 3. Workforce, Finance & Security
- [ ] **Working Time & NMW**: Timesheets generated from authoritative server clock-in/out; adjustments logged separately.
- [ ] **Financial Controls**: Second-person cash confirmation, non-self-approval, dual-authorisation above threshold, monthly reconciliation.
- [ ] **Cyber Essentials / DSPT & Penetration Test**: Complete external pen-test, enforce kiosk mode on company tablets, and establish paper-record outage contingency.
