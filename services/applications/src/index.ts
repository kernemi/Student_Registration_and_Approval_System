// @p7/applications — service entrypoint (design.md §3.2).
import { Pool } from 'pg';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgApplicationsRepository } from './repositories/applications.repository.js';
import { RedisEventPublisher } from './events/redisEventPublisher.js';

const config = loadConfig();
const pool = new Pool({ connectionString: config.databaseUrl });

const eventPublisher = new RedisEventPublisher(config.redisUrl, 'application.reviewed');

export const app = createApp({
  applications: new PgApplicationsRepository(pool),
  jwtSecret: config.jwtSecret,
  eventPublisher,
});

if (process.env.NODE_ENV !== 'test') {
  (async () => {
    try {
      await eventPublisher.connect();
      const server = app.listen(config.port, () => {
        console.log(`@p7/applications listening on ${config.port}`);
      });

      const shutdown = (signal: string) => {
        console.log(`@p7/applications received ${signal}, shutting down`);
        server.close(() => {
          void pool.end().finally(() => process.exit(0));
        });
      };
      process.on('SIGTERM', () => shutdown('SIGTERM'));
      process.on('SIGINT', () => shutdown('SIGINT'));
    } catch (error) {
      console.error('[applications] failed to start', error);
      process.exit(1);
    }
  })();
}
