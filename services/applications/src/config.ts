// Environment configuration. Secrets come from the environment only
// (Requirements 9.7); production refuses to start without a JWT secret.
export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  redisUrl: string;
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
    databaseUrl:
      env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/p7',
    jwtSecret,
    port: positiveInt(env.PORT, 3002, 'PORT'),
    redisUrl: env.REDIS_URL?.trim() || 'redis://localhost:6379',
  };
}
