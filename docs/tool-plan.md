# Tool Plan - UniFlow

**Course:** SWEG5107 - Software Component Design  
**Team:** Kernemi Kidane (ETS0760/15, Leader), Kaleb Dagnachew (ETS0747/15), Lidiya Abebe (ETS0832/15), Nehemiah Mitiku (ETS1082/15)  
**Submission deadline:** 18 December 2026

## 1. Selected course tools

The team uses three primary tools: GitHub, Trello, and Figma.

| Area | Tool | Why chosen | How the team uses it | Evidence |
|---|---|---|---|---|
| Repositories | GitHub | Standard Git hosting with pull requests, review history, and Actions CI. | One repository; `main` protected by review convention; one branch per top-level task; commits named `feat(task-N): ...`; CI runs lint, tests, builds, database smoke test, and compose integration checks. | Repository: <https://github.com/kernemi/-Student_Registration_and_Approval_System>; workflow: `.github/workflows/ci.yml`; commit history via `git log --oneline`. |
| Collaboration | Trello | Lightweight Kanban board with checklists, owners, due dates, and notes. | Lists: `Project Docs & Links`, `Meetings & Decisions`, `To do`, `Doing`, `Review`, `Done`. Cards `T1`-`T14` track owner, due date, checklist, and evidence links. | Board: <https://trello.com/invite/b/6b1c33faa3752400514b6146/ATTI36e3800475fce7c77d538982d5f435c34027A370/p7-student-registration-approval-system>. |
| Front-end design | Figma | Collaborative wireframing and prototyping before implementation. | Wireframes and shared component vocabulary (`Button`, `Input`, `Table`, `Card`, `Modal`, `StatusBadge`, `Timeline`) guided the portal UI. | Figma prototype link to be attached in the final submission package; implemented equivalent lives in `front/src/design-system/` and `front/src/`. |

## 2. Supporting engineering and verification tools

| Purpose | Tool | Why chosen | Output in this repository |
|---|---|---|---|
| Interface contracts | OpenAPI 3.1 + AsyncAPI | Language-neutral source of truth for REST and Pub/Sub contracts. | `contracts/openapi/openapi.yaml`, `contracts/asyncapi/*.yaml`, and contract tests under `tests/contract/`. |
| Architecture diagrams | Mermaid | Diagrams stay in Git and are reviewable in diffs. | `docs/diagrams/component-diagram.md`, `state-machine.md`, `deployment-diagram.md`, and `UniFlow_UML_Component_Diagram.png`. |
| Packaging and runtime | Docker + Compose | Reproduces the full topology with one command. | Per-service Dockerfiles, `docker-compose.yml`, `.dockerignore`, `scripts/integration.sh`. |
| Automated tests | Vitest + fast-check + Supertest | One runner for unit, property, and HTTP-level tests. | Test suites across `front/`, `backend/`, standalone `notification/`, and compose integration tests under `tests/integration/`. |
| Infrastructure | Nginx, PostgreSQL, Redis, MinIO, MailHog | Gateway, persistence, event bus, object storage, and local SMTP capture. | `backend/gateway/nginx.conf`, `db/init.sql`/`seed.sql`, and Compose service definitions. |

## 3. Team workflow rules

1. **Trello to GitHub traceability.** A card moves to `Review` when its branch/PR is ready, and to `Done` after review, green CI, and a matching `progress.md` entry.
2. **Ownership.** Every component has a named owner; every member contributes commits and can explain their component.
3. **Synthetic data only.** Seeds, uploads, messages, and checkout flows use invented identities and no real money.
4. **Secrets.** `.env` is never committed; `.env.example` documents required variables.
5. **Evidence capture.** Save screenshots/artifacts needed for the final report package (board, CI, prototype, portal, MailHog).


