// Environment configuration. Secrets come from the environment only
// (Requirements 9.7); production refuses to start without a JWT secret.
export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  redisUrl: string;
  /** Base URL of the Payment service's internal approval hook. */
  paymentsUrl: string;
  internalApiKey: string;
  /** Standard fee created on approval. */
  registrationFeeAmount: number;
  registrationFeeDescription: string;
}

function positiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function feeAmount(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return 1500;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || Number(parsed.toFixed(2)) !== parsed) {
    throw new Error('REGISTRATION_FEE_AMOUNT must be a positive amount with at most two decimals');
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

  const internalApiKey =
    env.INTERNAL_API_KEY?.trim() ||
    (isProduction ? '' : 'dev-only-insecure-internal-key');
  if (!internalApiKey) {
    throw new Error('INTERNAL_API_KEY must be set in production');
  }

  return {
    databaseUrl:
      env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/uniflow',
    jwtSecret,
    port: positiveInt(env.PORT, 3002, 'PORT'),
    redisUrl: env.REDIS_URL?.trim() || 'redis://localhost:6379',
    paymentsUrl: env.PAYMENTS_URL?.trim() || 'http://localhost:3004',
    internalApiKey,
    registrationFeeAmount: feeAmount(env.REGISTRATION_FEE_AMOUNT),
    registrationFeeDescription:
      env.REGISTRATION_FEE_DESCRIPTION?.trim() || 'Registration fee',
  };
}

