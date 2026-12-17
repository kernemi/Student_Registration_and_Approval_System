// Environment configuration for the Notification service. Every secret comes
// from the environment; production refuses to start without a JWT secret.
export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  redisUrl: string;
  smtpHost: string;
  smtpPort: number;
  emailFrom: string;
  /** Synthetic studentId -> email mapping for the MailHog demo. */
  emailDirectory: Record<string, string>;
  /** Domain used when an event's student is not in the mapping. */
  emailFallbackDomain: string;
}

function positiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function parseEmailDirectory(value: string | undefined): Record<string, string> {
  if (!value || value.trim() === '') return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('NOTIFICATION_EMAILS must be a JSON object of studentId -> email');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('NOTIFICATION_EMAILS must be a JSON object of studentId -> email');
  }
  const entries = Object.entries(parsed as Record<string, unknown>);
  for (const [id, email] of entries) {
    if (typeof email !== 'string' || email.trim() === '') {
      throw new Error(`NOTIFICATION_EMAILS has an invalid email for "${id}"`);
    }
  }
  return Object.fromEntries(entries.map(([id, email]) => [id, String(email)]));
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';
  const jwtSecret =
    env.JWT_SECRET?.trim() || (isProduction ? '' : 'dev-only-insecure-jwt-secret');
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set in production');
  }

  return {
    databaseUrl:
      env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/uniflow',
    jwtSecret,
    port: positiveInt(env.PORT, 3005, 'PORT'),
    redisUrl: env.REDIS_URL?.trim() || 'redis://localhost:6379',
    smtpHost: env.SMTP_HOST?.trim() || 'localhost',
    smtpPort: positiveInt(env.SMTP_PORT, 1025, 'SMTP_PORT'),
    emailFrom: env.SMTP_FROM?.trim() || 'no-reply@uniflow.local',
    emailDirectory: parseEmailDirectory(env.NOTIFICATION_EMAILS),
    emailFallbackDomain: env.NOTIFICATION_EMAIL_DOMAIN?.trim() || 'students.uniflow.local',
  };
}


