import { Pool } from 'pg';
import { resolvePgSsl } from '@uniflow/auth-middleware';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgPaymentsRepository } from './repositories/payments.repository.js';
import { createPaymentProvider } from './providers/index.js';
import { RedisPaymentEventPublisher } from './events/redisEventPublisher.js';

const config = loadConfig();
const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: resolvePgSsl(config.databaseUrl),
});
const provider = createPaymentProvider(config);
const eventPublisher = new RedisPaymentEventPublisher(config.redisUrl, 'payment.completed');

export const app = createApp({
  payments: new PgPaymentsRepository(pool),
  provider,
  jwtSecret: config.jwtSecret,
  internalApiKey: config.internalApiKey,
  eventPublisher,
  callbackUrl: config.callbackUrl,
});

if (process.env.NODE_ENV !== 'test') {
  (async () => {
    try {
      await eventPublisher.connect();
      const server = app.listen(config.port, () => {
        console.log(`@uniflow/payments listening on ${config.port}`);
      });

      const shutdown = (signal: string) => {
        console.log(`@uniflow/payments received ${signal}, shutting down`);
        server.close(() => {
          void pool.end().finally(() => process.exit(0));
        });
      };
      process.on('SIGTERM', () => shutdown('SIGTERM'));
      process.on('SIGINT', () => shutdown('SIGINT'));
    } catch (error) {
      console.error('[payments] failed to start', error);
      process.exit(1);
    }
  })();
}

