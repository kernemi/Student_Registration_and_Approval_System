// @p7/auth — service entrypoint (scaffold; routes arrive in later tasks).
import express from 'express';

export const app = express();

app.get('/healthz', (_req, res) => {
  res.status(200).json({ service: 'auth', status: 'ok' });
});

const PORT = Number(process.env.PORT ?? 3000);

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`@p7/auth listening on ${PORT}`);
  });
}
