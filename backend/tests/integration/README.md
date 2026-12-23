# Integration Tests (`backend/tests/integration/`)

Compose-stack integration tests verifying end-to-end flows across live containers:
- Payment completion → Redis `payment.completed` → notification creation + `REGISTERED` status transition
- Approval → internal `POST /internal/fees` creation hook
- Document upload → storage → download stream
- Registrar review → `application.reviewed` notification
- Gateway `502 SERVICE_UNAVAILABLE` degradation when a downstream service is stopped

Run against a live Docker Compose stack from `student-registration/`:
```bash
npm run verify:compose
```
