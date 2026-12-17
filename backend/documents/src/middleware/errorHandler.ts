import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { HttpError } from '../lib/httpError.js';

/**
 * Central error handler: known errors map to the shared contract, unexpected
 * errors become an opaque 500 and never leak a stack trace (design.md §9).
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: error.flatten(),
      },
    });
    return;
  }

  if (error instanceof MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    res.status(400).json({
      error: {
        code: tooLarge ? 'FILE_TOO_LARGE' : 'VALIDATION_ERROR',
        message: tooLarge ? 'The file exceeds the 5 MB limit' : error.message,
      },
    });
    return;
  }

  // body-parser / malformed multipart errors carry a 4xx status.
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      res.status(status).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'The request could not be parsed',
        },
      });
      return;
    }
  }

  const errorId = `err_${Math.random().toString(36).slice(2, 10)}`;
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[documents] unhandled error ${errorId}`, error);
  }
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  });
}
