# P7 documentation pack

These notes are the repository-native source material for the 8–12 page final
report (`kiro.md` §12). Every diagram has a Mermaid source plus a readable
table, so the artifacts remain reviewable in a diff rather than only as images.

| Document | What it covers | Report section |
|---|---|---|
| [`tool-plan.md`](./tool-plan.md) | GitHub / Trello / Figma chosen, how they are used, and their outputs; supporting tools and AI-assistance disclosure | §2, §9 |
| [`diagrams/component-diagram.md`](./diagrams/component-diagram.md) | Ball-and-socket component model, provided/required interface map, hierarchical + event-driven composition | §3, §5, §7 |
| [`diagrams/interfaces.md`](./diagrams/interfaces.md) | Per-component provided/required interface tables with routes, events and contracts | §3 |
| [`diagrams/state-machine.md`](./diagrams/state-machine.md) | Eight legal status transitions and the guard rules | §4, §5 |
| [`diagrams/deployment-diagram.md`](./diagrams/deployment-diagram.md) | Compose topology, ports, volumes and per-deployable container build | §7, §8 |
| [`reuse.md`](./reuse.md) | Chapter 5 evaluation of MinIO, MailHog, pdfkit, exceljs, bcrypt, jsonwebtoken and the `PaymentProvider` adapter | §6, §9 |
| [`diagrams/P7_UML_Component_Diagram.png`](./diagrams/P7_UML_Component_Diagram.png) | Rendered UML ball-and-socket component diagram retained for slides/report | §5 |

The executable evidence lives alongside these notes: `contracts/`,
`tests/contract/`, `tests/integration/`, `.github/workflows/ci.yml` and the
top-level `README.md`.
