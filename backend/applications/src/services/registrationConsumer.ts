// Registration consumer (Requirements 7.1, 7.2): a valid payment.completed
// event moves AWAITING_PAYMENT -> REGISTERED. Every other current status is a
// logged mismatch that leaves the application untouched; the consumer keeps
// running. Redelivery after success is therefore also a safe no-op.
import { HttpError } from '../lib/httpError.js';
import type { ApplicationsService } from './applications.service.js';
import { parsePaymentCompleted } from '../events/paymentCompletedEvent.js';

export type RegistrationOutcome = 'registered' | 'mismatch' | 'invalid';

export interface ConsumerLogger {
  info(message: string): void;
  warn(message: string): void;
}

export class RegistrationConsumer {
  constructor(
    private readonly service: ApplicationsService,
    private readonly logger: ConsumerLogger = console,
  ) {}

  /** Handle one raw Redis message. Never throws for bad input or a mismatch. */
  async ingest(channel: string, raw: string): Promise<RegistrationOutcome> {
    const event = parsePaymentCompleted(channel, raw);
    if (!event) {
      this.logger.warn(
        `[applications] discarded malformed event on "${channel}" (${raw.slice(0, 120)})`,
      );
      return 'invalid';
    }

    try {
      await this.service.transitionAsSystem(event.applicationId, 'paymentCompleted');
      this.logger.info(
        `[applications] payment.completed registered application ${event.applicationId} (reference ${event.reference})`,
      );
      return 'registered';
    } catch (error) {
      if (error instanceof HttpError && error.code === 'ILLEGAL_TRANSITION') {
        const from = (error.details as { from?: string } | undefined)?.from;
        this.logger.warn(
          `[applications] payment.completed ignored for application ${event.applicationId}: ` +
            `${describeStatus(from)} is not AWAITING_PAYMENT`,
        );
        return 'mismatch';
      }
      if (error instanceof HttpError && error.status === 404) {
        this.logger.warn(
          `[applications] payment.completed ignored: application ${event.applicationId} does not exist`,
        );
        return 'mismatch';
      }
      this.logger.warn(
        `[applications] payment.completed failed for application ${event.applicationId}: ` +
          `${(error as Error).message}`,
      );
      return 'mismatch';
    }
  }
}

function describeStatus(status: string | undefined): string {
  if (!status) return 'the current status';
  return status === 'REGISTERED' ? 'REGISTERED (already processed)' : status;
}
