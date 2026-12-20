import { Pool } from 'pg';
import { resolvePgSsl } from '@uniflow/auth-middleware';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgReportsRepository } from './repositories/reports.repository.js';

const config = loadConfig();
const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: resolvePgSsl(config.databaseUrl),
});

export const app = createApp({
  reports: new PgReportsRepository(pool, config.reportRole),
  jwtSecret: config.jwtSecret,
});

if (process.env.NODE_ENV !== 'test') {
  const server = app.listen(config.port, () => {
    console.log(`@uniflow/reports listening on ${config.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`@uniflow/reports received ${signal}, shutting down`);
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

