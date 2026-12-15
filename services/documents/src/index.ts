// @uniflow/documents — service entrypoint (design.md §3.2).
import { Pool } from 'pg';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { PgDocumentsRepository } from './repositories/documents.repository.js';
import { MinioDocumentStorage } from './storage.js';

const config = loadConfig();
const pool = new Pool({ connectionString: config.databaseUrl });
const storage = new MinioDocumentStorage(config.minio);

export const app = createApp({
  documents: new PgDocumentsRepository(pool),
  storage,
  jwtSecret: config.jwtSecret,
});

if (process.env.NODE_ENV !== 'test') {
  try {
    // The bucket is created once on startup (design.md §11 infra table).
    await storage.ensureBucket();

    const server = app.listen(config.port, () => {
      console.log(`@uniflow/documents listening on ${config.port}`);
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

