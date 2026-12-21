import { DomainError } from '../../../src/domain/errors.ts';
import { parseGymStatus, parseNewGym } from '../../../src/domain/gyms.ts';

function fieldErrors(work: () => unknown): Record<string, string> {
  try {
    work();
  } catch (err) {
    expect(err).toBeInstanceOf(DomainError);
    expect((err as DomainError).code).toBe('validation_failed');
    return (err as DomainError).details.fields ?? {};
  }
  throw new Error('Expected a validation error');
}

describe('gym rules (FR-015, FR-016)', () => {
  it('trims and NFC-normalizes the name', () => {
    expect(parseNewGym({ name: '  Cafe\u0301 Barbell ' })).toEqual({ name: 'Café Barbell' });
  });

  it('accepts 1 to 100 characters, counted as characters', () => {
    expect(parseNewGym({ name: 'X' }).name).toBe('X');
    expect(parseNewGym({ name: '💪'.repeat(100) }).name).toHaveLength(200);
    expect(fieldErrors(() => parseNewGym({ name: '💪'.repeat(101) }))).toHaveProperty('name');
  });

  it.each([undefined, null, {}, { name: '' }, { name: '   ' }, { name: 42 }])(
    'refuses the body %p',
    (body) => {
      expect(fieldErrors(() => parseNewGym(body))).toHaveProperty('name');
    },
  );

  it("doesn't repeat the name in its message", () => {
    const fields = fieldErrors(() => parseNewGym({ name: `secret ${'x'.repeat(100)}` }));
    expect(fields.name).not.toContain('secret');
  });

  describe('list filter', () => {
    it('lists active gyms unless removed ones are asked for', () => {
      expect(parseGymStatus(undefined)).toBe('active');
      expect(parseGymStatus('active')).toBe('active');
      expect(parseGymStatus('removed')).toBe('removed');
    });

    it.each(['', 'all', 'ACTIVE', ['active']])('refuses the filter %p', (status) => {
      expect(fieldErrors(() => parseGymStatus(status))).toHaveProperty('status');
    });
  });
});
