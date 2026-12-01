
# Nutrition Challenge Constitution

## Purpose

Nutrition Challenge is a multi-tenant SaaS application for running time-boxed gym nutrition
challenges. It serves two goals at once:

1. A **reference example** of good coding practice and spec-to-code delivery using AI-assisted
   development with Spec Kit.
2. A **real tool**, used by one gym (about 100 participants and about 10 admins) for its
   January challenge.

When those goals conflict, **showcase quality wins**. Scope is cut to protect quality; quality
is never cut to protect scope.

## Core Principles

### I. Spec-Driven Traceability

- Every feature MUST start as a spec (`/speckit-specify`) before any code is written.
- Every functional requirement MUST have a stable ID (e.g. `FR-012`), and the plan, tasks,
  tests and commits that implement it MUST reference that ID.
- Code with no traceable requirement MUST NOT be merged. If something needs building and isn't
  in a spec, the spec MUST be updated first.
- Specs, plans and tasks MUST be committed to the repository and kept up to date with the code.

*Rationale: the project exists to show that a spec can be followed to working code and back.*

### II. Test-First (NON-NEGOTIABLE)

- TDD is mandatory: write the test, see it fail, implement, see it pass, then refactor.
- Jest is the test runner for both the API and the web app.
- Every acceptance scenario in a spec MUST map to at least one automated test.
- API endpoints MUST have integration tests covering success, validation failure,
  authorization failure and cross-tenant access attempts.
- Tests MUST be deterministic and runnable headless from the WSL command line. Tests that need
  a real browser are run from the Windows host and MUST NOT block the headless suite.
- The headless test suite MUST run in a GitHub Actions workflow on every push and pull request.
- Coverage MUST be at least 90% lines and branches for domain/business logic and 80% overall.
  Coverage is a floor, not the goal.

*Rationale: tests are the executable form of the spec and the main evidence of quality.*

### III. Tenant Isolation

- The system is truly multi-tenant even though only one gym will use it.
- Every tenant-owned record MUST carry a tenant identifier, and every data access path MUST be
  scoped to the caller's tenant. Scoping MUST be enforced in one central layer, not repeated by
  hand in each query.
- A user MUST NOT be able to read, change or infer another tenant's data. Automated tests MUST
  prove this for every tenant-owned resource.
- Roles (at minimum: participant, tenant admin) MUST be scoped per tenant. An orchestrator role
  MUST exist to manage tenants; it is itself tenant-agnostic.

*Rationale: multi-tenancy is a core design point of the showcase, and leaking data between
tenants is the most serious failure a SaaS product can have.*

### IV. Privacy & Security by Default

- Personal data MUST be limited to what the challenge needs: name, email, password credential,
  and challenge measurements (e.g. pre/post body weight and other measurements defined in
  specs). No photos.
- All participant data is private. Only the participant and their tenant's admins can see it.
  It MUST NOT appear in logs, error messages or analytics.
- Passwords MUST be hashed with a modern adaptive algorithm (argon2id or bcrypt) and never
  stored or logged in plain text. Login and password-reset endpoints MUST be rate-limited.
- All input MUST be validated at the API boundary. Secrets MUST come from environment
  configuration (or a secret manager) and MUST NOT be committed.
- Participants MUST be able to delete their account and data. The data retention policy after a
  challenge ends MUST be defined in a spec before launch.

*Rationale: real people's body data is involved, and handling it well is part of the example.*

### V. API-First Contracts

- The Node API is the only way to reach data and business logic. The React web app has no
  privileged access, so a future native app can do everything the web app does.
- Every endpoint MUST be described in a versioned contract (OpenAPI) before it is
  implemented. Contract tests keep the code and the contract in sync.
- Breaking API changes MUST bump the API version.
- Request/response types MUST be shared from a single source in the monorepo, not written
  twice.

*Rationale: keeps the door open for native clients and makes the contract part of the spec
trail.*

### VI. Mobile-First Web

- UI MUST be designed and built for small screens first, then scaled up to larger ones.
- Core participant flows (log in, record a measurement, view progress) MUST be fully usable on
  a phone-sized viewport.
- UI components and patterns MUST be consistent across the app and come from one shared
  component set.
- There is no formal accessibility target. Semantic HTML is still the default.

*Rationale: participants will mostly use the app on their phones, at the gym or at home.*

### VII. Simplicity & Exemplary Code

- Build only what a spec asks for (YAGNI). No speculative abstractions, frameworks or
  infrastructure.
- Code MUST follow SOLID principles and keep business logic separate from transport (HTTP)
  and persistence.
- Linting and formatting MUST be enforced automatically. Code MUST pass lint, type checks and
  the full test suite before merge.
- Names, structure and commit history SHOULD be readable by someone learning from this repo.
- Observability is NOT a principle at this stage. OpenTelemetry, Prometheus and Grafana may be
  added later as an amendment. Code MUST NOT block adding them later, but nothing is built for
  it now.

*Rationale: the repository is a portfolio piece, so clarity counts as much as correctness.*

## Technology & Environment Constraints

- **Repository:** a monorepo containing the API, the web app and shared packages (types,
  validation, contract).
- **API:** Node.js.
- **Web:** React, mobile-first.
- **Testing:** Jest. TDD per Principle II.
- **Development environment:** WSL on Windows. The CLI has no browser. Dev servers MUST be
  reachable from the Windows host browser, for example by binding to `0.0.0.0` or using WSL
  localhost forwarding. Tooling MUST NOT assume a browser in the Linux environment.
- **Deployment:** the demo runs on an Akamai service. Deployment config MUST be kept in the
  repo and be reproducible.
- **Timeline:** the app must be ready for the gym's January challenge. Scope is cut to meet the
  date. Principles are not.
- Database, ORM, auth library and hosting details are chosen in `/speckit-plan` and MUST
  comply with this constitution.

## Development Workflow

1. `/speckit-specify` → `/speckit-clarify` (if anything is unclear) → `/speckit-plan` →
   `/speckit-tasks` → `/speckit-implement`.
2. Every plan MUST include a Constitution Check that confirms compliance with each principle.
   Any deviation MUST be justified in the plan's Complexity Tracking section.
3. Tasks MUST be ordered test-first: test tasks come before the implementation tasks they cover.
4. Work happens on short-lived feature branches. Commits MUST reference requirement IDs.
5. **Definition of done:** tests written first and passing, coverage thresholds met, lint and
   type checks clean, contract updated, spec/plan/tasks match the code, and the feature has
   been checked on a phone-sized viewport from the Windows host browser.
6. Solo project: the developer reviews his own work (including AI-generated code) against this
   constitution before merging.

## Governance

- This constitution takes precedence over all other project practices and guidance.
- Amendments are made by the developer, recorded in the Sync Impact Report at the top of this
  file, and versioned with semantic versioning:
  - **MAJOR:** a principle is removed or redefined in a way that breaks compatibility.
  - **MINOR:** a principle or section is added, or guidance is materially expanded.
  - **PATCH:** wording clarifications and typo fixes.
- Dependent templates (plan, spec, tasks) MUST be updated in the same change as any
  amendment.
- Compliance is checked at every plan's Constitution Check and before every merge.

**Version**: 1.0.0 | **Ratified**: 2026-11-29 | **Last Amended**: 2026-11-29
