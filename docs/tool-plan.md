# Tool Plan — P7: Student Registration and Approval System

**Course:** SWEG5107 — Software Component Design<br>
**Team:** Kernemi Kidane (ETS0760/15, Leader), Kaleb Dagnachew (ETS0747/15), Lidiya Abebe (ETS0832/15), Nehemiah Mitiku (ETS1082/15)<br>
**Submission deadline:** 18 December 2026

---

## 1. Selected course tools (assignment guideline §3)

The assignment requires at least two tools from the course tool list. The team
uses **three** primary tools — GitHub, Trello and Figma — covering source
control, collaboration and user-interface design. Container, contract and test
tools in §2 are supporting engineering tools for §5 evidence.

| Area | Tool | Why chosen | How the team uses it | Concrete output / evidence |
|---|---|---|---|---|
| **Repositories** | **GitHub** | Industry-standard Git hosting with PRs, review history and Actions CI in one place; essential for proving four individual contributions across a multi-service monorepo. | One repository; `main` is protected by review convention; one branch per top-level task; commits named `feat(task-N): ...`; `.github/workflows/ci.yml` runs lint, tests, builds, database smoke test and the compose integration job on every push/PR. | Repo: <https://github.com/kernemi/-Student_Registration_and_Approval_System><br>Workflow: `.github/workflows/ci.yml` (`verify`, `database`, `integration` jobs)<br>History: `git log --oneline` (T1–T14 commits)<br>CI badge/screenshots for final report §2 |
| **Collaboration** | **Trello** | Lightweight Kanban with checklists, owners, due dates and meeting notes; faster to adopt than a full issue tracker for a 10-day team project. | Six lists: `Project Docs & Links`, `Meetings & Decisions`, `To do`, `Doing`, `Review`, `Done`. Cards `T1`–`T14` carry the owner, due date, phase label, checklist and a commit/PR evidence link. | Board invite/view link: <https://trello.com/invite/b/6b1c33faa3752400514b6146/ATTI36e3800475fce7c77d538982d5f435c34027A370/p7-student-registration-approval-system><br>Board screenshots for final report §2 |
| **Front-end design** | **Figma** | Real-time collaborative wireframing and clickable prototyping let the team agree on all ten screens before implementation, and define the shared component vocabulary once. | Kaleb leads the wireframes and shared component library (`Button`, `Input`, `Table`, `Card`, `Modal`, `StatusBadge`, `Timeline`); the team reviews high-fidelity mockups and the clickable flow for login, student and registrar roles. | Figma prototype URL: **[to be inserted by Kaleb once the viewable prototype is published]**; component-library and prototype screenshots for final report §2. The implemented equivalent is `packages/design-system` and the screens listed in `apps/portal/README.md`. |

> The Figma link is the only output not yet embedded in this repository. The
> Trello link above is viewable without a login wall; the Figma file must be
> shared with "anyone with the link can view" before submission.

---

## 2. Supporting engineering and verification tools (assignment guideline §5)

| Purpose | Tool | Why chosen | Output in this repository |
|---|---|---|---|
| Interface contracts | **OpenAPI 3.1 + AsyncAPI** | Language-neutral source of truth for REST and Pub/Sub; lets client, services and tests agree without sharing code. | `contracts/openapi/openapi.yaml`, `contracts/asyncapi/asyncapi.yaml`, `contracts/asyncapi/payment.completed.yaml`, `contracts/asyncapi/application.reviewed.yaml`; checked by `tests/contract/contracts.test.ts` and service-side property tests. |
| Architecture diagrams | **Mermaid** | Diagrams stay in Git, reviewable in diffs and renderable on GitHub; a rendered UML image is retained for the report. | `docs/diagrams/component-diagram.md`, `state-machine.md`, `deployment-diagram.md`, `P7_UML_Component_Diagram.png`. |
| Packaging and runtime | **Docker + Compose** | One command reproduces the whole topology, including infrastructure and seeded data, on any Docker host. | Multi-stage Dockerfile per deployable, `docker-compose.yml`, `.dockerignore`, `scripts/integration.sh`. |
| Automated tests | **Vitest + fast-check + Supertest** | One runner for unit, property and HTTP-level tests with deterministic seeding and injectable repositories. | 35 test files / 236 local tests; contract and compose-stack integration suites; CI matrix; `--testTimeout=20000` for the bcrypt property. |
| HTTP and event infrastructure | **Nginx, PostgreSQL, Redis, MinIO, MailHog** | Mediated gateway, schema-per-service persistence, event bus, object storage and zero-risk development SMTP. | `gateway/nginx.conf`, `database/init.sql`/`seed.sql`, Compose services, `services/documents` and `services/notifications`. |
| AI assistance | **OpenCode agent** | Used during implementation for scaffolding review, property-test ideas, documentation drafting and cross-file consistency checks; every suggestion was reviewed and adapted by the team, never copied blindly. | Commit history and this documentation set; no AI-generated personal data, credentials or real payment details. |

---

## 3. Team workflow rules

1. **Trello → GitHub traceability.** A card moves from `Doing` to `Review`
   only when its branch is pushed and a PR is open. It moves to `Done` only
   after peer review, green CI and a matching entry in `progress.md`.
2. **Ownership.** Every component has one named owner (§1 and
   `docs/diagrams/interfaces.md`); every member has commits in `git log` and
   explains their own component in the presentation.
3. **Synthetic data only.** Seeds, uploads, MailHog messages and sandbox
   checkout use invented identities and no real money.
4. **Secrets.** `.env` is never committed; `.env.example` documents every
   variable. Demo defaults are deliberately marked `dev-only-insecure-*`.
5. **Evidence capture.** Before submission, save screenshots of the Trello
   board, a green Actions run, the Figma prototype, the portal demo and a
   MailHog inbox. Reference them in final report §2 and §8.

---

## 4. How this plan maps to the final report (kiro.md §12)

| Report section | Artifact from this repository |
|---|---|
| 1. Project and scope | `README.md`, `requirements.md` |
| 2. Tools chosen and why | This file (§1–§3) plus the Trello, CI and Figma screenshots |
| 3. Components and provided/required interfaces | `docs/diagrams/interfaces.md`, `docs/diagrams/component-diagram.md` |
| 4. Common features | `README.md`, per-service READMEs, `apps/portal/README.md` |
| 5. UML ball-and-socket + contracts | `docs/diagrams/*.md`, `P7_UML_Component_Diagram.png`, `contracts/` |
| 6. Reuse (Chapter 5 criteria) | `docs/reuse.md` |
| 7. Composition and integration | `docs/diagrams/component-diagram.md`, `docs/diagrams/deployment-diagram.md` |
| 8. Packaging and testing evidence | `README.md`, `.github/workflows/ci.yml`, `tests/contract/`, `tests/integration/`, `progress.md` |
| 9. Citations including AI tools | This file (§2), `docs/reuse.md`, package manifests |
