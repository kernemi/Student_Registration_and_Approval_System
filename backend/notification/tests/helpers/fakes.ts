import type {
  EmailMessage,
  EmailSender,
  RecipientDirectory,
} from '../../src/email/emailSender.js';
import type { IngestLogger } from '../../src/services/notificationProcessor.js';

export class RecordingEmailSender implements EmailSender {
  readonly messages: EmailMessage[] = [];
  shouldFail = false;

  async send(message: EmailMessage): Promise<void> {
    if (this.shouldFail) throw new Error('smtp unavailable');
    this.messages.push(message);
  }
}

export class FixedRecipientDirectory implements RecipientDirectory {
  constructor(private readonly emails: Record<string, string>) {}

  emailFor(studentId: string): string {
    return this.emails[studentId] ?? `${studentId}@students.uniflow.local`;
  }
}

export class RecordingLogger implements IngestLogger {
  readonly infoMessages: string[] = [];
  readonly warnings: string[] = [];

  info(message: string): void {
    this.infoMessages.push(message);
  }

  warn(message: string): void {
    this.warnings.push(message);
  }

  get discarded(): number {
    return this.warnings.filter((message) => message.includes('discarded malformed'))
      .length;
  }
}

