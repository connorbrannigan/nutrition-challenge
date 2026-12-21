import { retryAfterSeconds, throttle } from '../../../src/domain/throttle.ts';

const now = new Date('2026-12-20T12:00:00Z');
const minutesAgo = (...minutes: number[]) =>
  minutes.map((m) => new Date(now.getTime() - m * 60_000));

describe('sign-in throttling (FR-010)', () => {
  it('allows 4 failures for an email and 19 from a source', () => {
    expect(retryAfterSeconds({ email: minutesAgo(1, 2, 3, 4), source: [] }, now)).toBeNull();
    expect(
      retryAfterSeconds({ email: [], source: minutesAgo(...Array(19).fill(1)) }, now),
    ).toBeNull();
  });

  it('blocks for 15 minutes after the 5th failure for an email', () => {
    expect(retryAfterSeconds({ email: minutesAgo(1, 2, 3, 4, 5), source: [] }, now)).toBe(14 * 60);
  });

  it('blocks for 15 minutes after the 20th failure from a source', () => {
    expect(retryAfterSeconds({ email: [], source: minutesAgo(...Array(20).fill(2)) }, now)).toBe(
      13 * 60,
    );
  });

  it('keeps the full 15 minutes even as the first failures age out', () => {
    // Failures at 14, 13, 12, 11 and 10 minutes ago: blocked until 15 minutes after the 5th.
    expect(retryAfterSeconds({ email: minutesAgo(14, 13, 12, 11, 10), source: [] }, now)).toBe(
      5 * 60,
    );
  });

  it("doesn't count failures spread over more than 15 minutes", () => {
    expect(retryAfterSeconds({ email: minutesAgo(1, 2, 3, 4, 16), source: [] }, now)).toBeNull();
  });

  it('ends the block once 15 minutes have passed', () => {
    expect(
      retryAfterSeconds({ email: minutesAgo(20, 19, 18, 17, 16), source: [] }, now),
    ).toBeNull();
  });

  it('rounds the wait up to a whole second', () => {
    const failures = Array.from({ length: 5 }, () => new Date(now.getTime() - 60_500));
    expect(retryAfterSeconds({ email: failures, source: [] }, now)).toBe(14 * 60);
  });

  it('says how far back failures matter', () => {
    expect(throttle.lookBackMs).toBe(30 * 60_000);
  });
});
