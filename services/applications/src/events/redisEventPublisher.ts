// Redis Pub/Sub publisher for application.reviewed. Publishes JSON on the
// channel named by the Application service configuration.
import { createClient } from 'redis';
import type { ApplicationReviewedEvent, EventPublisher } from './applicationReviewedEvent.js';

type RedisClient = ReturnType<typeof createClient>;

export class RedisEventPublisher implements EventPublisher {
  private readonly client: RedisClient;

  constructor(
    private readonly url: string,
    private readonly channel: string,
  ) {
    this.client = createClient({ url });
  }

  async connect(): Promise<void> {
    await this.client.connect();
  }

  async publish(event: ApplicationReviewedEvent): Promise<void> {
    await this.client.publish(this.channel, JSON.stringify(event));
  }
}
