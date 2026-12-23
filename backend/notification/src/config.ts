export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  redisUrl: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser?: string;
  smtpPass?: string;
  emailFrom: string;
  emailDirectory: Record<string, string>;
  emailFallbackDomain: string;
  registrarUserIds: string[];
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

  const smtpPort = positiveInt(env.SMTP_PORT, 1025, 'SMTP_PORT');
  const smtpSecureRaw = env.SMTP_SECURE?.trim().toLowerCase();
  const smtpSecure =
    smtpSecureRaw === 'true' || smtpSecureRaw === '1'
      ? true
      : smtpSecureRaw === 'false' || smtpSecureRaw === '0'
        ? false
        : smtpPort === 465;
  const smtpUser = env.SMTP_USER?.trim() || undefined;
  const smtpPass = env.SMTP_PASS?.trim() || undefined;

  return {
    databaseUrl:
      env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/uniflow',
    jwtSecret,
    port: positiveInt(env.PORT, 3005, 'PORT'),
    redisUrl: env.REDIS_URL?.trim() || 'redis://localhost:6379',
    smtpHost: env.SMTP_HOST?.trim() || 'localhost',
    smtpPort,
    smtpSecure,
    ...(smtpUser ? { smtpUser } : {}),
    ...(smtpPass ? { smtpPass } : {}),
    emailFrom: env.SMTP_FROM?.trim() || 'no-reply@uniflow.local',
    emailDirectory: parseEmailDirectory(env.NOTIFICATION_EMAILS),
    emailFallbackDomain: env.NOTIFICATION_EMAIL_DOMAIN?.trim() || 'students.uniflow.local',
    registrarUserIds: (
      env.REGISTRAR_USER_ID ??
      '33333333-3333-4333-8333-333333333333,77777777-7777-4777-8777-777777777777'
    )
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  };
}


