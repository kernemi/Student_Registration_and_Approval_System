# Application status state machine

This is the Mermaid source for the state diagram in the report. The executable
model is `services/applications/src/stateMachine.ts` — a pure function of
`(from, event, role)` with no I/O, clock or database access. It is the only
authority for legal transitions (Requirements 4.1–4.7, Property 1).

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED : submit [student]
    RETURNED --> SUBMITTED : submit [student]
    SUBMITTED --> UNDER_REVIEW : startReview [registrar]
    UNDER_REVIEW --> REJECTED : reject [registrar]
    UNDER_REVIEW --> RETURNED : return [registrar]
    UNDER_REVIEW --> APPROVED : approve [registrar]
    APPROVED --> AWAITING_PAYMENT : feeCreated [system]
    AWAITING_PAYMENT --> REGISTERED : paymentCompleted [system]
    DRAFT --> [*] : discard
```

## Transition table (the model under test)

| # | From | Event | Actor | To | Trigger in the running system |
|---:|---|---|---|---|---|
| 1 | `DRAFT` | `submit` | student | `SUBMITTED` | `POST /api/applications/:id/submit` |
| 2 | `RETURNED` | `submit` | student | `SUBMITTED` | same route after the student edits |
| 3 | `SUBMITTED` | `startReview` | registrar | `UNDER_REVIEW` | `POST /api/applications/:id/start-review` |
| 4 | `UNDER_REVIEW` | `reject` | registrar | `REJECTED` | `POST /api/applications/:id/review` (`decision: reject`, comment required) |
| 5 | `UNDER_REVIEW` | `return` | registrar | `RETURNED` | same route (`decision: return`, comment required) |
| 6 | `UNDER_REVIEW` | `approve` | registrar | `APPROVED` | same route (`decision: approve`) |
| 7 | `APPROVED` | `feeCreated` | system | `AWAITING_PAYMENT` | internal approval hook after `POST /internal/fees` succeeds |
| 8 | `AWAITING_PAYMENT` | `paymentCompleted` | system | `REGISTERED` | applications Redis consumer validates `payment.completed` |

Every other `(from, event, role)` combination is illegal. The API responds
`400 ILLEGAL_TRANSITION` and leaves the persisted status unchanged
(Property 2). `feeCreated` and `paymentCompleted` are system-only: no HTTP route
can invoke them. `REJECTED` and `REGISTERED` are terminal.

## Why the two system transitions matter

`approve` deliberately stops at `APPROVED`. The Applications service calls the
Payments internal fee hook first; `fees.application_id` is unique, so a retry is
idempotent. Only on success does it record `APPROVED` and dispatch `feeCreated`.
If Payments is down, the response is `502 FEE_CREATION_FAILED`, the status stays
`UNDER_REVIEW`, and no event is published.

Likewise, Payment never calls Applications. It publishes `payment.completed`;
the registration consumer validates the AsyncAPI payload and applies
`paymentCompleted` only from `AWAITING_PAYMENT`. A redelivery or an event for a
`SUBMITTED` application is logged as a mismatch, with no write and no crash.
