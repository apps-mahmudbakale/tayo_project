# CareHub Pro

**CareHub Pro** is a unified, multi-building Care Home Management and Operations Platform built with **React + TypeScript + Vite + Tailwind CSS + TanStack Query + Zod + Recharts** and **Supabase (PostgreSQL, Auth, Storage, Realtime, Edge Functions, RLS)**.

## Documentation Deliverables (`docs/`)

1. [PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md)
2. [CONSOLIDATED_REQUIREMENTS.md](docs/CONSOLIDATED_REQUIREMENTS.md)
3. [SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md)
4. [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
5. [DATABASE_RELATIONSHIPS.md](docs/DATABASE_RELATIONSHIPS.md)
6. [ROLE_PERMISSION_MATRIX.md](docs/ROLE_PERMISSION_MATRIX.md)
7. [SECURITY_AND_RLS.md](docs/SECURITY_AND_RLS.md)
8. [MODULE_IMPLEMENTATION_PLAN.md](docs/MODULE_IMPLEMENTATION_PLAN.md)
9. [API_AND_EDGE_FUNCTIONS.md](docs/API_AND_EDGE_FUNCTIONS.md)
10. [TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md)
11. [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)
12. [COMPLIANCE_CHECKLIST.md](docs/COMPLIANCE_CHECKLIST.md)
13. [DECISIONS_AND_OPEN_QUESTIONS.md](docs/DECISIONS_AND_OPEN_QUESTIONS.md)
14. [CHANGELOG.md](docs/CHANGELOG.md)

## Quick Start

```bash
cp .env.example .env
# Populate VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY

npm install
npm test          # Vitest unit & RBAC tests
npm run build     # TypeScript check + Vite production bundle
npm run dev       # Start development server at http://localhost:5173
```

## Supabase Setup

1. Apply migrations in `supabase/migrations/` (`20261224000001` through `20261224000006`).
2. Seed synthetic development data from `supabase/seed.sql`.
3. Deploy Edge Functions in `supabase/functions/` (`auth-login`, `shift-start`, `shift-close`, `medication-witness`).
