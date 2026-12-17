// Redis Pub/Sub publisher for payment.completed. The channel name is shared
// with the Notification and Application consumers (design.md §5.2).
import { createClient } from 'redis';
import type {
  PaymentCompletedEvent,
  PaymentEventPublisher,
} from './paymentCompletedEvent.js';

type RedisClient = ReturnType<typeof createClient>;

export class RedisPaymentEventPublisher implements PaymentEventPublisher {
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

  async publish(event: PaymentCompletedEvent): Promise<void> {
    await this.client.publish(this.channel, JSON.stringify(event));
  }
}
