import { DomainError } from '../../../src/domain/errors.ts';
import { parseGymId, parseGymListQuery, parseNewGym } from '../../../src/domain/gyms.ts';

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

  describe('list query (FR-016, R16)', () => {
    const id = '7f58d1cd-4906-4600-b756-e869ea38470e';

    it('starts on page 1 of active gyms', () => {
      expect(parseGymListQuery({})).toEqual({ status: 'active', page: 1 });
      expect(parseGymListQuery(undefined)).toEqual({ status: 'active', page: 1 });
    });

    it('takes the status, page and gym asked for, and ignores anything else', () => {
      expect(parseGymListQuery({ status: 'removed', page: '3', gymId: id, sort: 'x' })).toEqual({
        status: 'removed',
        page: 3,
        gymId: id,
      });
    });

    it.each(['', 'all', 'ACTIVE', ['active']])('refuses the status %p', (status) => {
      expect(fieldErrors(() => parseGymListQuery({ status }))).toHaveProperty('status');
    });

    it.each(['0', '-1', '1.5', 'two', '', '1e3', '99999999999'])('refuses the page %p', (page) => {
      expect(fieldErrors(() => parseGymListQuery({ page }))).toHaveProperty('page');
    });

    it.each(['not-a-uuid', ''])('refuses the gym %p', (gymId) => {
      expect(fieldErrors(() => parseGymListQuery({ gymId }))).toHaveProperty('gymId');
    });

    it('reports every broken part at once', () => {
      expect(Object.keys(fieldErrors(() => parseGymListQuery({ status: 'x', page: '0' })))).toEqual(
        ['status', 'page'],
      );
    });
  });

  describe('gym ID', () => {
    it('accepts a UUID in either case', () => {
      const id = '7F58D1CD-4906-4600-B756-E869EA38470E';
      expect(parseGymId(id)).toBe(id);
    });

    it.each(['not-a-uuid', '', undefined, 42, '7f58d1cd-4906-4600-b756-e869ea38470e-extra'])(
      'treats %p as not found',
      (raw) => {
        expect(() => parseGymId(raw)).toThrow(expect.objectContaining({ code: 'gym_not_found' }));
      },
    );
  });
});
