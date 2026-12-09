// @p7/applications — service entrypoint (scaffold; routes arrive in later tasks).
import express from 'express';

export const app = express();

app.get('/healthz', (_req, res) => {
  res.status(200).json({ service: 'applications', status: 'ok' });
});

const PORT = Number(process.env.PORT ?? 3001);

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`@p7/applications listening on ${PORT}`);
  });
}
