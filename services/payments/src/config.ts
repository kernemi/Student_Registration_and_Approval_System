// Environment configuration for the Payment service. Secrets come from the
// environment only (Requirements 9.7); production refuses to start without a
// JWT secret or a payment signing secret.
import type { ProviderName } from './providers/types.js';

export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  redisUrl: string;
  provider: ProviderName;
  signingSecret: string;
  chapaSecret: string;
  /** Portal origin used to build the mock sandbox URL; empty = relative. */
  portalBaseUrl: string;
  /** Provider-facing callback URL (informational for the mock adapter). */
  callbackUrl: string;
  /** Shared secret for the Applications approval hook (internal API). */
  internalApiKey: string;
}

function positiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function providerName(value: string | undefined): ProviderName {
  const name = (value ?? 'mock').trim().toLowerCase();
  if (name !== 'mock' && name !== 'chapa') {
    throw new Error(`PAYMENT_PROVIDER must be "mock" or "chapa" (received "${value}")`);
  }
  return name;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';

  const jwtSecret =
    env.JWT_SECRET?.trim() || (isProduction ? '' : 'dev-only-insecure-jwt-secret');
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set in production');
  }

  const provider = providerName(env.PAYMENT_PROVIDER);
  const signingSecret =
    env.PAYMENT_SIGNING_SECRET?.trim() ||
    (isProduction ? '' : 'dev-only-insecure-payment-secret');
  if (!signingSecret) {
    throw new Error('PAYMENT_SIGNING_SECRET must be set in production');
  }

  const chapaSecret = env.CHAPA_SECRET?.trim() ?? '';
  if (provider === 'chapa' && isProduction && !chapaSecret) {
    throw new Error('CHAPA_SECRET must be set when PAYMENT_PROVIDER=chapa');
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
    port: positiveInt(env.PORT, 3004, 'PORT'),
    redisUrl: env.REDIS_URL?.trim() || 'redis://localhost:6379',
    provider,
    signingSecret,
    chapaSecret,
    portalBaseUrl: env.PORTAL_BASE_URL?.trim() ?? '',
    callbackUrl: env.PAYMENT_CALLBACK_URL?.trim() || '/api/payments/callback',
    internalApiKey,
  };
}

