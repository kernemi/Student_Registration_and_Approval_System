// SMTP port (MailHog in development). Kept behind an interface so the event
// processor can be tested without a mail server.
import nodemailer from 'nodemailer';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  from: string;
}

export class NodemailerEmailSender implements EmailSender {
  private readonly transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: false,
      // MailHog has no auth/TLS; a real provider would add credentials here.
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    });
  }
}

/** Resolve the recipient address for an event's student. */
export interface RecipientDirectory {
  emailFor(studentId: string): string;
}

/**
 * Development directory. The AsyncAPI payload intentionally carries no email
 * (loose coupling), so the MailHog demo maps the synthetic seeded students.
 * Unknown students get a deterministic synthetic address rather than failing.
 */
export class ConfiguredRecipientDirectory implements RecipientDirectory {
  constructor(
    private readonly byStudentId: Record<string, string>,
    private readonly fallbackDomain = 'students.uniflow.local',
  ) {}

  emailFor(studentId: string): string {
    const configured = this.byStudentId[studentId];
    if (configured) return configured;
    return `student-${studentId.replace(/-/g, '').slice(0, 8)}@${this.fallbackDomain}`;
  }
}

