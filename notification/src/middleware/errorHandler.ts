import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/httpError.js';

/**
 * Central error handler: maps known errors to the shared contract and returns
 * an opaque 500 for anything unexpected, never a stack trace (design.md §9).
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

  // body-parser errors (malformed JSON, oversized body) carry a 4xx status.
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      const tooLarge = status === 413;
      res.status(status).json({
        error: {
          code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'VALIDATION_ERROR',
          message: tooLarge ? 'Request body is too large' : 'Request body is not valid JSON',
        },
      });
      return;
    }
  }

  const errorId = `err_${Math.random().toString(36).slice(2, 10)}`;
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[notifications] unhandled error ${errorId}`, error);
  }
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  });
}
