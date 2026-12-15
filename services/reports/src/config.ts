// Environment configuration. The report service reads cross-schema data via the
// read-only report_reader role (documented exception, design.md §2.1).
export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  /** pg role assumed for report queries (must be NOLOGIN read-only). */
  reportRole: string;
}

function positiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';
  const jwtSecret =
    env.JWT_SECRET?.trim() || (isProduction ? '' : 'dev-only-insecure-jwt-secret');
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set in production');
  }

  return {
    databaseUrl: env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/uniflow',
    jwtSecret,
    port: positiveInt(env.PORT, 3006, 'PORT'),
    reportRole: env.REPORT_DB_ROLE?.trim() || 'report_reader',
  };
}

