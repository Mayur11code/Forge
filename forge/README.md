## ⚒️ Engineered Forge — Application Root

A multi-tenant, event-driven project execution and DAG workflow orchestration platform.

> [!IMPORTANT]
> **Active Product Development & Release 1 Acceptance:**
> - [PRODUCT_COMPLETION_TRACKER.md](docs/product/PRODUCT_COMPLETION_TRACKER.md) — Authoritative single source of truth for all Release 1 capabilities and milestones.
> - [Release 1 Verification Record](docs/product/verification-record.md) — Full verification matrix covering Release Gates G0–G7 and Journeys J1–J8, J9A, J10A.
> - [Demonstrator Walkthrough Script](docs/demo-script.md) — Step-by-step 3–5 minute evaluator walkthrough using the `forge-demo` seed environment.
> - [Operator User Guide](docs/user-guide.md) — Comprehensive guide detailing 15 core operator workflows with real routes and UI controls.
> - [Root README](../README.md) — Architecture overview, security invariants, and test metrics.

---

## Quickstart

Requires Node 20+ (CI verified on Node 22) and PostgreSQL.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (DATABASE_URL, AUTH_SECRET are required)
cp .env.example .env

# 3. Apply database migrations
npx prisma migrate deploy

# 4. Seed the demonstration environment (forge-demo, demo@forge.com)
$env:SEED_PASSWORD="ForgeDemoSeed123!" # Windows PowerShell
npm run seed:demo

# 5. Start the development server at http://localhost:3000
npm run dev
```

---

## Testing & Quality Gates

```bash
# Static analysis and compile-time verification
npx prisma generate
npx tsc --noEmit
npm run lint

# Automated unit and integration test matrix (122 suites, 1,978 tests)
npm test

# Full End-to-End Product Acceptance Suite (11 test cases covering J1-J10A & G0-G7)
npx playwright test src/tests/e2e/product-acceptance.test.ts --project=chromium

# Production Build
npm run build
```

---

## Release 1 Truthful Status

- **Edition:** Developer Edition / Team Preview
- **Active Provider:** Credentials Auth (Google OAuth deferred pending schema migration)
- **Email Delivery:** Internal notifications active; external SMTP deferred pending custom domain DNS
- **Billing:** Commercial Razorpay checkout decommissioned to eliminate commercial UX deception
- **Workflows:** Visual ReactFlow canvas, action versioning, zero-write simulation, immutable triggers, and saga compensation
