import { Pool } from 'pg';
import { resolvePgSsl } from '@uniflow/auth-middleware';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgApplicationsRepository } from './repositories/applications.repository.js';
import { RedisEventPublisher } from './events/redisEventPublisher.js';
import { RedisEventSubscriber } from './events/redisSubscriber.js';
import { HttpFeeCreateClient } from './clients/feeClient.js';
import { RegistrationConsumer } from './services/registrationConsumer.js';
import type { ApplicationsService } from './services/applications.service.js';

const config = loadConfig();
const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: resolvePgSsl(config.databaseUrl),
});
const repository = new PgApplicationsRepository(pool);

const eventPublisher = new RedisEventPublisher(config.redisUrl, 'application.reviewed');
const feeClient = new HttpFeeCreateClient(config.paymentsUrl, config.internalApiKey);

export const app = createApp({
  applications: repository,
  jwtSecret: config.jwtSecret,
  eventPublisher,
  submittedEventPublisher: {
    publish: (event) => eventPublisher.publishTo('application.submitted', event),
  },
  feeClient,
  feeAmount: config.registrationFeeAmount,
  feeDescription: config.registrationFeeDescription,
});

const service = app.locals.applicationsService as ApplicationsService;
const consumer = new RegistrationConsumer(service);
const subscriber = new RedisEventSubscriber(
  config.redisUrl,
  ['payment.completed'],
  (channel, raw) => consumer.ingest(channel, raw),
);

if (process.env.NODE_ENV !== 'test') {
  (async () => {
    try {
      await eventPublisher.connect();
      await subscriber.connect();
      const server = app.listen(config.port, () => {
        console.log(`@uniflow/applications listening on ${config.port}`);
      });

      const shutdown = (signal: string) => {
        console.log(`@uniflow/applications received ${signal}, shutting down`);
        server.close(() => {
          void subscriber
            .disconnect()
            .finally(() => pool.end())
            .finally(() => process.exit(0));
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

