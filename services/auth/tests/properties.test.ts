// Property-based tests for the auth primitives (design.md §8).
// Feature: p7-student-registration
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import bcrypt from 'bcryptjs';
import {
  signToken,
  verifyToken,
  TokenError,
  type Role,
  type AuthenticatedUser,
} from '@p7/auth-middleware';

const roleArb: fc.Arbitrary<Role> = fc.constantFrom('student', 'registrar');

const userArb: fc.Arbitrary<AuthenticatedUser> = fc.record({
  id: fc.uuid(),
  role: roleArb,
  name: fc.option(fc.string({ minLength: 1, maxLength: 40 }), { nil: undefined }),
});

const secretArb = fc.string({ minLength: 8, maxLength: 48 });

describe('Property 4: JWT sign/verify round trip', () => {
  it('verifies claims for any user and rejects a wrong secret or expiry', () => {
    fc.assert(
      fc.property(userArb, secretArb, (user, secret) => {
        const token = signToken(user, { secret, expiresIn: '8h' });

        const claims = verifyToken(token, secret);
        expect(claims.sub).toBe(user.id);
        expect(claims.role).toBe(user.role);
        expect(claims.name).toBe(user.name);

        // A different secret must fail verification.
        expect(() => verifyToken(token, `${secret}-other`)).toThrow(TokenError);

        // An already-expired token must fail with reason 'expired'.
        const expired = signToken(user, { secret, expiresIn: -1 });
        try {
          verifyToken(expired, secret);
          expect.unreachable('expired token verified');
        } catch (error) {
          expect(error).toBeInstanceOf(TokenError);
          expect((error as TokenError).reason).toBe('expired');
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('Property 5: bcrypt separates passwords', () => {
  it('accepts the original password and rejects any other', async () => {
    // Cost 4 keeps 100 property iterations fast; production uses cost 10.
    const passwordArb = fc.stringMatching(/^[\x20-\x7e]{1,40}$/);

    await fc.assert(
      fc.asyncProperty(passwordArb, fc.constant('!'), async (password, suffix) => {
        const other = `${password}${suffix}`;
        const hash = await bcrypt.hash(password, 4);

        expect(hash).not.toBe(password);
        expect(hash).toMatch(/^\$2[aby]\$/);
        expect(await bcrypt.compare(password, hash)).toBe(true);
        expect(await bcrypt.compare(other, hash)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
