// Redis Pub/Sub subscriber for payment.completed. Errors are logged so a
// transient broker or handler failure cannot crash the API service.
import { createClient } from 'redis';

type RedisClient = ReturnType<typeof createClient>;

export interface SubscriberLogger {
  info(message: string): void;
  warn(message: string): void;
}

export class RedisEventSubscriber {
  private readonly client: RedisClient;

  constructor(
    url: string,
    private readonly channels: readonly string[],
    private readonly onMessage: (channel: string, raw: string) => Promise<unknown>,
    private readonly logger: SubscriberLogger = console,
  ) {
    this.client = createClient({ url });
    this.client.on('error', (error: Error) => {
      this.logger.warn(`[applications] redis error: ${error.message}`);
    });
  }

  async connect(): Promise<void> {
    await this.client.connect();
    for (const channel of this.channels) {
      await this.client.subscribe(channel, (message, subscribedChannel) => {
        void this.onMessage(subscribedChannel, message).catch((error: unknown) => {
          this.logger.warn(
            `[applications] handler failed for ${subscribedChannel}: ${(error as Error).message}`,
          );
        });
      });
      this.logger.info(`[applications] subscribed to ${channel}`);
    }
  }

  async disconnect(): Promise<void> {
    if (this.client.isOpen) {
      await this.client.quit();
    }
  }
}
