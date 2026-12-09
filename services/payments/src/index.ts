// @p7/payments — service entrypoint (scaffold; routes arrive in later tasks).
import express from 'express';

export const app = express();

app.get('/healthz', (_req, res) => {
  res.status(200).json({ service: 'payments', status: 'ok' });
});

const PORT = Number(process.env.PORT ?? 3003);

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`@p7/payments listening on ${PORT}`);
  });
}
