// Pure document validation (Property 7). No filesystem, database or MinIO
// access: the service calls this before storing anything, so a rejected file
// never reaches object storage or PostgreSQL.
import { extname } from 'node:path';

export const MAX_FILE_SIZE = 5 * 1024 * 1024;

export const FILE_TYPES = ['pdf', 'jpg', 'png'] as const;
export type FileType = (typeof FILE_TYPES)[number];

export const DOC_TYPES = ['transcript', 'id_card', 'other'] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const MIME_BY_TYPE: Record<FileType, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
};

const TYPE_BY_EXTENSION: Record<string, FileType> = {
  '.pdf': 'pdf',
  '.jpg': 'jpg',
  '.jpeg': 'jpg',
  '.png': 'png',
};

const TYPE_BY_MIME: Record<string, FileType> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
};

export interface FileInput {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  /** Defaults to `buffer.length`; tests may pass a declared size explicitly. */
  size?: number;
}

export type ValidationResult =
  | { ok: true; fileType: FileType }
  | { ok: false; code: string; reason: string };

/** True when the buffer starts with one of the accepted magic signatures. */
export function detectMagicType(buffer: Buffer): FileType | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'pdf';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  return null;
}

/**
 * Validate MIME type, extension, magic bytes and size. The declared MIME and
 * extension must both identify a supported type and must agree with each other
 * and with the bytes, so renaming an executable to `.pdf` is still rejected.
 */
export function validateDocument(input: FileInput): ValidationResult {
  const size = input.size ?? input.buffer.length;

  if (size <= 0) {
    return { ok: false, code: 'EMPTY_FILE', reason: 'The file is empty' };
  }
  if (size > MAX_FILE_SIZE) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      reason: 'The file exceeds the 5 MB limit',
    };
  }

  const byExtension = TYPE_BY_EXTENSION[extname(input.filename).toLowerCase()];
  const byMime = TYPE_BY_MIME[input.mimeType.toLowerCase()];

  if (!byExtension || !byMime) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FILE_TYPE',
      reason: 'Only PDF, JPG or PNG files are accepted',
    };
  }
  if (byExtension !== byMime) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FILE_TYPE',
      reason: 'The file extension does not match its content type',
    };
  }

  const magic = detectMagicType(input.buffer);
  if (magic !== byExtension) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FILE_TYPE',
      reason: 'The file content does not match its declared type',
    };
  }

  return { ok: true, fileType: byExtension };
}
