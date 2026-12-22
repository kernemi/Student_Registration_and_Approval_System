import { Pool } from 'pg';
import { resolvePgSsl } from '@uniflow/auth-middleware';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgDocumentsRepository } from './repositories/documents.repository.js';
import { MinioDocumentStorage, SupabaseDocumentStorage } from './storage.js';

const config = loadConfig();
const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: resolvePgSsl(config.databaseUrl),
});
const storage =
  config.storageProvider === 'supabase' && config.supabase
    ? new SupabaseDocumentStorage(config.supabase)
    : new MinioDocumentStorage(config.minio);

export const app = createApp({
  documents: new PgDocumentsRepository(pool),
  storage,
  jwtSecret: config.jwtSecret,
});

if (process.env.NODE_ENV !== 'test') {
  try {
    await storage.ensureBucket();

    const server = app.listen(config.port, () => {
      console.log(`@uniflow/documents listening on ${config.port} (${config.storageProvider})`);
    });

    const shutdown = (signal: string) => {
      console.log(`@uniflow/documents received ${signal}, shutting down`);
      server.close(() => {
        void pool.end().finally(() => process.exit(0));
      });
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('[documents] failed to start', error);
    process.exit(1);
  }
}
