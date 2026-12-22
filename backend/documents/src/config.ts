export type StorageProvider = 'minio' | 'supabase';

export interface MinioConfig {
  endPoint: string;
  port: number;
  useSSL: boolean;
  region?: string;
  accessKey: string;
  secretKey: string;
  bucket: string;
}

export interface SupabaseStorageConfig {
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  storageProvider: StorageProvider;
  minio: MinioConfig;
  supabase?: SupabaseStorageConfig;
}

function positiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

export function parseEndpoint(raw: string): { endPoint: string; port: number; useSSL: boolean } {
  const withScheme = /^[a-z]+:\/\//i.test(raw) ? raw : `http://${raw}`;
  const url = new URL(withScheme);
  const useSSL = url.protocol === 'https:';
  const port = url.port ? Number(url.port) : useSSL ? 443 : 80;
  return { endPoint: url.hostname, port, useSSL };
}

function resolveStorageProvider(env: NodeJS.ProcessEnv): StorageProvider {
  const raw = env.STORAGE_PROVIDER?.trim().toLowerCase();
  if (raw === 'supabase' || raw === 'minio') return raw;
  if (raw) {
    throw new Error(`STORAGE_PROVIDER must be "minio" or "supabase" (received "${raw}")`);
  }
  return env.SUPABASE_URL?.trim() ? 'supabase' : 'minio';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';
  const jwtSecret =
    env.JWT_SECRET?.trim() || (isProduction ? '' : 'dev-only-insecure-jwt-secret');
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set in production');
  }

  const storageProvider = resolveStorageProvider(env);
  const endpoint = parseEndpoint(env.S3_ENDPOINT?.trim() || 'http://localhost:9000');
  const region = env.S3_REGION?.trim() || (endpoint.useSSL ? 'auto' : undefined);
  const bucket = env.SUPABASE_STORAGE_BUCKET?.trim() || env.MINIO_BUCKET?.trim() || 'documents';

  let supabase: SupabaseStorageConfig | undefined;
  if (storageProvider === 'supabase') {
    const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '';
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
    if (!url || !serviceRoleKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set when STORAGE_PROVIDER=supabase');
    }
    supabase = { url, serviceRoleKey, bucket };
  }

  return {
    databaseUrl:
      env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/uniflow',
    jwtSecret,
    port: positiveInt(env.PORT, 3003, 'PORT'),
    storageProvider,
    minio: {
      ...endpoint,
      ...(region ? { region } : {}),
      accessKey:
        env.S3_ACCESS_KEY?.trim() || env.MINIO_ROOT_USER?.trim() || 'minioadmin',
      secretKey:
        env.S3_SECRET?.trim() || env.MINIO_ROOT_PASSWORD?.trim() || 'minioadmin',
      bucket: env.MINIO_BUCKET?.trim() || 'documents',
    },
    ...(supabase ? { supabase } : {}),
  };
}
