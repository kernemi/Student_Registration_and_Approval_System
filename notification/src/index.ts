// @uniflow/notifications — service entrypoint (design.md §3.2).
import { Pool } from 'pg';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgNotificationsRepository } from './repositories/notifications.repository.js';
import { NotificationProcessor } from './services/notificationProcessor.js';
import {
  ConfiguredRecipientDirectory,
  NodemailerEmailSender,
} from './email/emailSender.js';
import { RedisEventSubscriber } from './events/redisSubscriber.js';

const config = loadConfig();
const pool = new Pool({ connectionString: config.databaseUrl });
const repository = new PgNotificationsRepository(pool);

const processor = new NotificationProcessor(repository, {
  emailSender: new NodemailerEmailSender({
    host: config.smtpHost,
    port: config.smtpPort,
    from: config.emailFrom,
  }),
  recipientDirectory: new ConfiguredRecipientDirectory(
    config.emailDirectory,
    config.emailFallbackDomain,
  ),
});

const subscriber = new RedisEventSubscriber(
  config.redisUrl,
  ['payment.completed', 'application.reviewed'],
  (channel, raw) => processor.ingest(channel, raw),
);

export const app = createApp({
  notifications: repository,
  jwtSecret: config.jwtSecret,
});

if (process.env.NODE_ENV !== 'test') {
  (async () => {
    try {
      await subscriber.connect();
      const server = app.listen(config.port, () => {
        console.log(`@uniflow/notifications listening on ${config.port}`);
      });

      const shutdown = (signal: string) => {
        console.log(`@uniflow/notifications received ${signal}, shutting down`);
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
      console.error('[notifications] failed to start', error);
      process.exit(1);
    }
  })();
}

