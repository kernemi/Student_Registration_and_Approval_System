import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  detectMagicType,
  MAX_FILE_SIZE,
  validateDocument,
  type FileType,
} from '../src/documentValidation.js';

const PDF_MAGIC = Buffer.from('%PDF-1.7\n');
const JPG_MAGIC = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CONTRACT: Array<{ type: FileType; ext: string; mime: string; magic: Buffer }> = [
  { type: 'pdf', ext: 'pdf', mime: 'application/pdf', magic: PDF_MAGIC },
  { type: 'jpg', ext: 'jpg', mime: 'image/jpeg', magic: JPG_MAGIC },
  { type: 'png', ext: 'png', mime: 'image/png', magic: PNG_MAGIC },
];

function withMagic(type: FileType, payload: Uint8Array): Buffer {
  const entry = CONTRACT.find((item) => item.type === type)!;
  return Buffer.concat([entry.magic, Buffer.from(payload)]);
}

describe('document validation', () => {
  it('detects the three supported magic signatures', () => {
    expect(detectMagicType(PDF_MAGIC)).toBe('pdf');
    expect(detectMagicType(JPG_MAGIC)).toBe('jpg');
    expect(detectMagicType(PNG_MAGIC)).toBe('png');
    expect(detectMagicType(Buffer.from('MZ executable'))).toBeNull();
    expect(detectMagicType(Buffer.alloc(0))).toBeNull();
  });

  it('accepts each in-contract type with matching extension and MIME', () => {
    for (const entry of CONTRACT) {
      const result = validateDocument({
        buffer: Buffer.concat([entry.magic, Buffer.from('payload')]),
        filename: `transcript.${entry.ext}`,
        mimeType: entry.mime,
      });
      expect(result).toEqual({ ok: true, fileType: entry.type });
    }
  });

  it('accepts uppercase extensions and .jpeg aliases', () => {
    const pdf = Buffer.concat([PDF_MAGIC, Buffer.from('x')]);
    expect(
      validateDocument({ buffer: pdf, filename: 'A.PDF', mimeType: 'application/pdf' }),
    ).toEqual({ ok: true, fileType: 'pdf' });

    const jpg = Buffer.concat([JPG_MAGIC, Buffer.from('x')]);
    expect(
      validateDocument({ buffer: jpg, filename: 'photo.jpeg', mimeType: 'image/jpeg' }),
    ).toEqual({ ok: true, fileType: 'jpg' });
  });

  it('rejects empty files, oversized files, and unsupported or mismatched declarations', () => {
    const empty = validateDocument({ buffer: Buffer.alloc(0), filename: 'a.pdf', mimeType: 'application/pdf' });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.code).toBe('EMPTY_FILE');

    const tooLarge = validateDocument({
      buffer: PDF_MAGIC,
      filename: 'a.pdf',
      mimeType: 'application/pdf',
      size: MAX_FILE_SIZE + 1,
    });
    expect(tooLarge.ok).toBe(false);
    if (!tooLarge.ok) expect(tooLarge.code).toBe('FILE_TOO_LARGE');

    const exe = validateDocument({
      buffer: Buffer.from('MZ'),
      filename: 'tool.exe',
      mimeType: 'application/x-msdownload',
    });
    expect(exe.ok).toBe(false);
    if (!exe.ok) expect(exe.code).toBe('UNSUPPORTED_FILE_TYPE');

    const mismatched = validateDocument({
      buffer: Buffer.concat([PDF_MAGIC, Buffer.from('x')]),
      filename: 'a.png',
      mimeType: 'image/png',
    });
    expect(mismatched.ok).toBe(false);

    const disguised = validateDocument({
      buffer: Buffer.from('MZ not a pdf'),
      filename: 'a.pdf',
      mimeType: 'application/pdf',
    });
    expect(disguised.ok).toBe(false);
    if (!disguised.ok) expect(disguised.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('property: every in-contract file is accepted with the declared type', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CONTRACT),
        fc.uint8Array({ minLength: 1, maxLength: 512 }),
        (entry, payload) => {
          const buffer = Buffer.concat([entry.magic, Buffer.from(payload)]);
          const result = validateDocument({
            buffer,
            filename: `file.${entry.ext}`,
            mimeType: entry.mime,
          });
          return result.ok === true && result.fileType === entry.type;
        },
      ),
      { numRuns: 200 },
    );
  });

  it('property: out-of-contract declarations are always rejected', () => {
    const badDeclarations = fc.constantFrom(
      { ext: 'exe', mime: 'application/x-msdownload' },
      { ext: 'txt', mime: 'text/plain' },
      { ext: 'gif', mime: 'image/gif' },
      { ext: 'pdf', mime: 'text/plain' },
      { ext: 'png', mime: 'image/jpeg' },
      { ext: '', mime: 'application/pdf' },
    );

    fc.assert(
      fc.property(badDeclarations, fc.uint8Array({ maxLength: 512 }), (declaration, payload) => {
        const result = validateDocument({
          buffer: Buffer.from(payload),
          filename: `file${declaration.ext ? `.${declaration.ext}` : ''}`,
          mimeType: declaration.mime,
        });
        return result.ok === false;
      }),
      { numRuns: 200 },
    );
  });

  it('property: a supported declaration with the wrong magic bytes is rejected', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CONTRACT),
        fc.uint8Array({ minLength: 1, maxLength: 256 }),
        (entry, payload) => {
          // Prefixing "MZ" guarantees the payload cannot start with any
          // supported signature.
          const buffer = Buffer.concat([Buffer.from('MZ'), Buffer.from(payload)]);
          const result = validateDocument({
            buffer,
            filename: `file.${entry.ext}`,
            mimeType: entry.mime,
          });
          return result.ok === false;
        },
      ),
      { numRuns: 200 },
    );
  });

  it('property: size boundary is exactly 5 MiB', () => {
    const payload = Buffer.concat([withMagic('pdf', new Uint8Array()), Buffer.alloc(MAX_FILE_SIZE - PDF_MAGIC.length)]);
    expect(payload.length).toBe(MAX_FILE_SIZE);
    expect(
      validateDocument({ buffer: payload, filename: 'a.pdf', mimeType: 'application/pdf' }).ok,
    ).toBe(true);

    const over = Buffer.concat([payload, Buffer.from([0])]);
    const result = validateDocument({
      buffer: over,
      filename: 'a.pdf',
      mimeType: 'application/pdf',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('FILE_TOO_LARGE');
  });
});
