import { describe, it, expect } from 'vitest';
import { signToken, verifyToken, TokenError } from '../src/index.js';

const SECRET = 'unit-test-secret';
const USER = { id: '11111111-1111-4111-8111-111111111111', role: 'student' as const, name: 'Abebe' };

describe('signToken / verifyToken', () => {
  it('round-trips the claims', () => {
    const token = signToken(USER, { secret: SECRET });
    expect(verifyToken(token, SECRET)).toEqual({
      sub: USER.id,
      role: USER.role,
      name: USER.name,
    });
  });

  it('omits the optional name when absent', () => {
    const token = signToken({ id: USER.id, role: 'registrar' }, { secret: SECRET });
    const claims = verifyToken(token, SECRET);
    expect(claims.name).toBeUndefined();
    expect(claims.role).toBe('registrar');
  });

  it('rejects a token signed with a different secret', () => {
    const token = signToken(USER, { secret: SECRET });
    expect(() => verifyToken(token, 'wrong-secret')).toThrow(TokenError);
    try {
      verifyToken(token, 'wrong-secret');
    } catch (error) {
      expect((error as TokenError).reason).toBe('invalid');
    }
  });

  it('rejects an expired token with reason "expired"', () => {
    const token = signToken(USER, { secret: SECRET, expiresIn: -1 });
    try {
      verifyToken(token, SECRET);
      expect.unreachable('expired token verified');
    } catch (error) {
      expect(error).toBeInstanceOf(TokenError);
      expect((error as TokenError).reason).toBe('expired');
    }
  });

  it('rejects a token with an invalid role claim', () => {
    // Hand-craft a token with a bogus role using the same secret.
    const forged = signToken({ ...USER, role: 'superadmin' as never }, { secret: SECRET });
    expect(() => verifyToken(forged, SECRET)).toThrow(TokenError);
  });

  it('rejects garbage strings', () => {
    expect(() => verifyToken('not-a-jwt', SECRET)).toThrow(TokenError);
  });
});
