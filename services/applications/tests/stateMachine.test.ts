import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  canEdit,
  canTransition,
  EVENTS,
  IllegalTransitionError,
  STATUSES,
  transition,
  TRANSITION_TABLE,
  type Event,
  type MachineRole,
  type Status,
} from '../src/stateMachine.js';

const ROLES: MachineRole[] = ['student', 'registrar', 'system'];

function documentedRow(from: Status, event: Event, role: MachineRole) {
  return TRANSITION_TABLE.find(
    (row) => row.from === from && row.event === event && row.role === role,
  );
}

describe('application state machine', () => {
  it('contains exactly the eight documented transitions', () => {
    expect(TRANSITION_TABLE).toHaveLength(8);
    expect(TRANSITION_TABLE.map((row) => `${row.from}:${row.event}:${row.role}`)).toEqual([
      'DRAFT:submit:student',
      'RETURNED:submit:student',
      'SUBMITTED:startReview:registrar',
      'UNDER_REVIEW:reject:registrar',
      'UNDER_REVIEW:return:registrar',
      'UNDER_REVIEW:approve:registrar',
      'APPROVED:feeCreated:system',
      'AWAITING_PAYMENT:paymentCompleted:system',
    ]);
  });

  it('allows exactly the documented row for every status/event/role combination', () => {
    for (const from of STATUSES) {
      for (const event of EVENTS) {
        for (const role of ROLES) {
          const expected = documentedRow(from, event, role);
          const decision = canTransition(from, event, role);
          expect(decision.allowed, `${from}/${event}/${role}`).toBe(Boolean(expected));
          if (expected) {
            expect(decision.allowed && decision.to).toBe(expected.to);
          } else {
            expect(decision.allowed).toBe(false);
            if (!decision.allowed) expect(decision.reason).toMatch(/cannot|Only a/i);
          }
        }
      }
    }
  });

  it('property: matches the transition table for generated combinations (>=100 runs)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...STATUSES),
        fc.constantFrom(...EVENTS),
        fc.constantFrom(...ROLES),
        (from, event, role) => {
          const expected = documentedRow(from, event, role);
          const decision = canTransition(from, event, role);

          if (!expected) return decision.allowed === false;
          return decision.allowed === true && decision.to === expected.to;
        },
      ),
      { numRuns: 300 },
    );
  });

  it('rejects representative illegal moves explicitly called out by the design', () => {
    expect(canTransition('DRAFT', 'startReview', 'registrar').allowed).toBe(false);
    expect(canTransition('SUBMITTED', 'approve', 'registrar').allowed).toBe(false);
    expect(canTransition('RETURNED', 'startReview', 'registrar').allowed).toBe(false);
    expect(canTransition('REJECTED', 'submit', 'student').allowed).toBe(false);
    expect(canTransition('REGISTERED', 'paymentCompleted', 'system').allowed).toBe(false);
    expect(canTransition('UNDER_REVIEW', 'feeCreated', 'system').allowed).toBe(false);
    expect(canTransition('DRAFT', 'submit', 'registrar').allowed).toBe(false);
    expect(canTransition('SUBMITTED', 'approve', 'student').allowed).toBe(false);
  });

  it('transition returns the target for table rows and throws otherwise', () => {
    expect(transition('DRAFT', 'submit')).toBe('SUBMITTED');
    expect(transition('RETURNED', 'submit')).toBe('SUBMITTED');
    expect(transition('SUBMITTED', 'startReview')).toBe('UNDER_REVIEW');
    expect(transition('UNDER_REVIEW', 'approve')).toBe('APPROVED');
    expect(transition('APPROVED', 'feeCreated')).toBe('AWAITING_PAYMENT');
    expect(transition('AWAITING_PAYMENT', 'paymentCompleted')).toBe('REGISTERED');
    expect(() => transition('DRAFT', 'approve')).toThrow(IllegalTransitionError);
  });

  it('property: canEdit is exactly DRAFT or RETURNED', () => {
    fc.assert(
      fc.property(fc.constantFrom(...STATUSES), (status) => {
        return canEdit(status) === (status === 'DRAFT' || status === 'RETURNED');
      }),
      { numRuns: 100 },
    );
  });
});
