export interface MinioConfig {
  endPoint: string;
  port: number;
  useSSL: boolean;
  region?: string;
  accessKey: string;
  secretKey: string;
  bucket: string;
}

export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  minio: MinioConfig;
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

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';
  const jwtSecret =
    env.JWT_SECRET?.trim() || (isProduction ? '' : 'dev-only-insecure-jwt-secret');
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set in production');
  }

  const endpoint = parseEndpoint(env.S3_ENDPOINT?.trim() || 'http://localhost:9000');
  const region = env.S3_REGION?.trim() || (endpoint.useSSL ? 'auto' : undefined);

  return {
    databaseUrl:
      env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/uniflow',
    jwtSecret,
    port: positiveInt(env.PORT, 3003, 'PORT'),
    minio: {
      ...endpoint,
      ...(region ? { region } : {}),
      accessKey:
        env.S3_ACCESS_KEY?.trim() || env.MINIO_ROOT_USER?.trim() || 'minioadmin',
      secretKey:
        env.S3_SECRET?.trim() || env.MINIO_ROOT_PASSWORD?.trim() || 'minioadmin',
      bucket: env.MINIO_BUCKET?.trim() || 'documents',
    },
  };
}

