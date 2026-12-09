import { describe, it, expect } from 'vitest';
import { AUTH_MIDDLEWARE_PLACEHOLDER } from '../src/index.js';

describe('auth-middleware scaffold', () => {
  it('package is importable', () => {
    expect(AUTH_MIDDLEWARE_PLACEHOLDER).toBe(true);
  });
});
