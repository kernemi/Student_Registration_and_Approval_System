import type { RequestHandler } from 'express';

export function createCorsMiddleware(rawOrigins = process.env.CORS_ORIGIN ?? ''): RequestHandler {
  const allowed = rawOrigins
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const allowAll = allowed.includes('*');

  return (req, res, next) => {
    const origin = req.headers.origin;
    if (allowAll) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    if (allowAll || (origin && allowed.includes(origin))) {
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Internal-API-Key');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}

export function resolvePgSsl(
  databaseUrl: string,
  dbSsl = process.env.DB_SSL,
): false | { rejectUnauthorized: false } {
  const flag = dbSsl?.trim().toLowerCase();
  if (flag === 'true' || flag === '1') return { rejectUnauthorized: false };
  if (flag === 'false' || flag === '0') return false;

  if (/sslmode=require|\.neon\.tech|\.supabase\.co|\.render\.com/i.test(databaseUrl)) {
    return { rejectUnauthorized: false };
  }
  return false;
}
