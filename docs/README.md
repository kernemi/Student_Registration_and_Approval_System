# UniFlow documentation pack

These notes are the repository-native source material for the final project
report. Each diagram has a Mermaid source and a readable table so the artifacts
remain reviewable in diffs.

| Document | What it covers |
|---|---|
| [`tool-plan.md`](./tool-plan.md) | Tool choices, workflow, and supporting engineering tools |
| [`diagrams/component-diagram.md`](./diagrams/component-diagram.md) | Component model, provided/required interfaces, and composition |
| [`diagrams/interfaces.md`](./diagrams/interfaces.md) | Per-component interface tables with routes, events, and contracts |
| [`diagrams/state-machine.md`](./diagrams/state-machine.md) | Application status transitions and guard rules |
| [`diagrams/deployment-diagram.md`](./diagrams/deployment-diagram.md) | Compose topology, ports, volumes, and container build notes |
| [`reuse.md`](./reuse.md) | Reused components and evaluation notes |
| [`diagrams/UniFlow_UML_Component_Diagram.png`](./diagrams/UniFlow_UML_Component_Diagram.png) | Rendered UML component diagram |

Executable evidence lives alongside these notes: `contracts/`, `tests/contract/`,
`tests/integration/`, `.github/workflows/ci.yml`, and the top-level `README.md`.


