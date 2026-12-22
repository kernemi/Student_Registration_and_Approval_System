import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { app } from '../src/index.js';

describe('notifications service scaffold', () => {
  it('GET /healthz responds 200 ok', async () => {
    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { status: string };
      expect(body.status).toBe('ok');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
