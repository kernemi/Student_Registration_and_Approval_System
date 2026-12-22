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
  secure?: boolean;
  user?: string;
  pass?: string;
}

export class NodemailerEmailSender implements EmailSender {
  private readonly transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure ?? config.port === 465,
      ...(config.user ? { auth: { user: config.user, pass: config.pass ?? '' } } : {}),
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

export interface RecipientDirectory {
  emailFor(studentId: string): string;
}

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

