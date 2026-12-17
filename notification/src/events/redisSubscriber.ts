// Redis subscriber for the two event channels. Each message is handed to the
// processor, which validates and dedups it; subscriber errors are logged so a
// transient broker issue cannot crash the HTTP service.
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
      this.logger.warn(`[notifications] redis error: ${error.message}`);
    });
  }

  async connect(): Promise<void> {
    await this.client.connect();
    for (const channel of this.channels) {
      await this.client.subscribe(channel, (message, subscribedChannel) => {
        void this.onMessage(subscribedChannel, message).catch((error: unknown) => {
          this.logger.warn(
            `[notifications] handler failed for ${subscribedChannel}: ${(error as Error).message}`,
          );
        });
      });
      this.logger.info(`[notifications] subscribed to ${channel}`);
    }
  }

  async disconnect(): Promise<void> {
    if (this.client.isOpen) {
      await this.client.quit();
    }
  }
}
