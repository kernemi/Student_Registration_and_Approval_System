// Fixed-window, in-memory rate limiter for login attempts (Requirement 1.6).
// Keyed by client IP; the clock is injectable so tests are deterministic.
import type { Request, RequestHandler } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  now?: () => number;
  key?: (req: Request) => string;
}

interface Entry {
  count: number;
  resetAt: number;
}

const MAX_TRACKED_CLIENTS = 10_000;

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const now = options.now ?? Date.now;
  const keyOf = options.key ?? ((req: Request) => req.ip ?? 'unknown');
  const hits = new Map<string, Entry>();

  return (req, res, next) => {
    const nowMs = now();

    // Opportunistic cleanup so a long-running process cannot leak memory.
    if (hits.size >= MAX_TRACKED_CLIENTS) {
      for (const [key, entry] of hits) {
        if (entry.resetAt <= nowMs) hits.delete(key);
      }
    }

    const key = keyOf(req);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= nowMs) {
      entry = { count: 0, resetAt: nowMs + options.windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > options.max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: `Too many login attempts. Try again in ${retryAfter} seconds.`,
        },
      });
      return;
    }

    next();
  };
}
