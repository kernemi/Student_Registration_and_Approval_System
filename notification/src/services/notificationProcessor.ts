// Event ingestion: validate -> dedup on event_id -> optional email. The
// repository's unique event_id is the exactly-once gate, so this pipeline is
// safe to run for duplicate Redis deliveries (Requirements 6.1, 7.3).
import {
  buildNotificationContent,
  parseEvent,
  type ConsumedEvent,
} from '../events/eventSchemas.js';
import type {
  NotificationRecord,
  NotificationsRepository,
} from '../repositories/notifications.repository.js';
import type { EmailSender, RecipientDirectory } from '../email/emailSender.js';

export type IngestOutcome = 'created' | 'duplicate' | 'invalid';

export interface IngestLogger {
  info(message: string): void;
  warn(message: string): void;
}

export interface NotificationProcessorOptions {
  emailSender?: EmailSender;
  recipientDirectory?: RecipientDirectory;
  logger?: IngestLogger;
  now?: () => Date;
}

export class NotificationProcessor {
  private readonly logger: IngestLogger;
  private readonly now: () => Date;

  constructor(
    private readonly notifications: NotificationsRepository,
    private readonly options: NotificationProcessorOptions = {},
  ) {
    this.logger = options.logger ?? console;
    this.now = options.now ?? (() => new Date());
  }

  /** Handle one raw Redis message. Never throws for bad/malformed input. */
  async ingest(channel: string, raw: string): Promise<IngestOutcome> {
    const event = parseEvent(channel, raw);
    if (!event) {
      this.logger.warn(
        `[notifications] discarded malformed event on "${channel}" (${raw.slice(0, 120)})`,
      );
      return 'invalid';
    }

    const content = buildNotificationContent(event);
    let notification: NotificationRecord | null;
    try {
      notification = await this.notifications.create({
        userId: content.userId,
        eventId: content.eventId,
        eventType: content.eventType,
        message: content.message,
        createdAt: this.now(),
      });
    } catch (error) {
      this.logger.warn(
        `[notifications] failed to store event ${content.eventId}: ${(error as Error).message}`,
      );
      return 'invalid';
    }

    if (!notification) {
      this.logger.info(`[notifications] duplicate event ${content.eventId} ignored`);
      return 'duplicate';
    }

    await this.sendEmail(event, content);
    return 'created';
  }

  private async sendEmail(
    event: ConsumedEvent,
    content: ReturnType<typeof buildNotificationContent>,
  ): Promise<void> {
    const { emailSender, recipientDirectory } = this.options;
    if (!content.email || !emailSender) return;

    const to = recipientDirectory
      ? recipientDirectory.emailFor(event.payload.studentId)
      : `${event.payload.studentId}@students.uniflow.local`;

    try {
      await emailSender.send({ to, ...content.email });
    } catch (error) {
      // The in-app notification is already durable; a mail outage must not
      // roll it back or crash the consumer.
      this.logger.warn(
        `[notifications] email for event ${content.eventId} failed: ${(error as Error).message}`,
      );
    }
  }
}

