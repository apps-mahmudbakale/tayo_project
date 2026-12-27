# CareHub Pro — Project Overview

## 1. Mission & Product Summary

**CareHub Pro** is a unified, production-oriented Care Home Management and Operations Platform designed for UK adult social care providers operating one or multiple care homes (buildings).

The platform connects frontline care delivery on company-issued tablets with operational oversight, clinical governance, workforce management, financial controls, and executive intelligence on desktop/laptop browsers—all backed by a single relational PostgreSQL database on Supabase with Row-Level Security (RLS), immutable audit logging, and real-time updates.

## 2. Core Value Proposition

1. **Closed-Loop Shift Control**: Staff cannot start care activities until they authenticate on a registered building device, verify physical presence (geofence + rotating tablet barcode), and acknowledge the previous shift's handover. Shifts cannot close until mandatory end-of-shift checks (cash, medication stock, building checks) and a structured handover are completed—or overridden by a manager with a logged reason.
2. **Actual-Time Workforce Accountability**: Timesheets are generated automatically from authoritative server-side clock-in and clock-out events upon shift closure, never from rostered hours. Corrections are recorded as audited adjustments.
3. **Single Source of Truth**: Every executive KPI, building traffic light, daily brief, and compliance indicator is aggregated directly from frontline care, medication, incident, and financial records.
4. **UK Regulatory Alignment**: Built with technical controls supporting UK GDPR, Data Protection Act 2018, CQC Regulations 12, 17, 18, and 20, NHS England Records Management Code of Practice, Misuse of Drugs Regulations 2001 (witnessed controlled drug workflows), and WCAG 2.1 AA accessibility.

## 3. Target Users & Devices

| Role | Primary Device | Core Focus |
|---|---|---|
| **Support Worker** | Building Tablet | Shift start/close, handover acknowledgement, daily notes, medication tasks/eMAR/PRN, incident/temp logs, cash/leave requests |
| **Team Lead** | Building Tablet / Site Laptop | Shift oversight, rota management, handover review, medication store & witness checks, daily note templates, staff events |
| **Manager** | Laptop / Desktop (Phone: summaries only) | Building dashboard, daily note review & voiding, shift overrides, fallback device authorisation, money & leave approvals, complaints/incidents |
| **HR / Deputy HR** | Laptop / Desktop | Staff directory, training/DBS/right-to-work, leave & timesheet approvals, staff events, money accounts |
| **Head of Operations** | Laptop / Desktop (Control Room) | All-building operational & compliance view, incident patterns, overrides, device health, daily briefs |
| **CEO** | Laptop / Desktop (Phone: summaries only) | Organisation-wide summaries, building comparisons, financial health, compliance trends, management reports |
| **System Administrator** | Laptop / Desktop | Organisations, buildings, geofences, device registration, roles & permissions, system settings, audit oversight |

## 4. Target Technology Stack

- **Frontend**: React 18+, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide React, React Router v6, TanStack Query, React Hook Form, Zod, Recharts.
- **Backend**: Supabase (PostgreSQL, Supabase Auth, Supabase Storage, Supabase Realtime, Supabase Edge Functions, PL/pgSQL functions & triggers).
- **Testing & Quality**: Vitest, React Testing Library, Playwright, ESLint, Prettier.
- **Archive Reference**: Consolidated from the supplied CareHub Pro archive (`Consolidated Build Plan`, `Build Documentation`, `Page Design v1 & v2`, `Page Preview`, `UK Compliance Guide`, `Flowcharts`, and the local Express/SQLite prototype).
