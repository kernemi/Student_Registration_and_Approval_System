import { Pool } from 'pg';
import { resolvePgSsl } from '@uniflow/auth-middleware';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgUsersRepository } from './repositories/users.repository.js';

const config = loadConfig();
const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: resolvePgSsl(config.databaseUrl),
});

export const app = createApp({
  users: new PgUsersRepository(pool),
  jwtSecret: config.jwtSecret,
  jwtExpiresIn: config.jwtExpiresIn,
  rateLimitMax: config.rateLimitMax,
  rateLimitWindowMs: config.rateLimitWindowMs,
});

if (process.env.NODE_ENV !== 'test') {
  const server = app.listen(config.port, () => {
    console.log(`@uniflow/auth listening on ${config.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`@uniflow/auth received ${signal}, shutting down`);
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

