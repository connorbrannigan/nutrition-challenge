import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// FR-018: sessions end after 30 days, or after 7 days without activity.
// GET /v1/me needs a session; until US1 implements it, a valid session gets 501 instead of 401.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let t: TestDatabase;
let f: Factories;
let api: TestApp;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
  api = await createTestApp(t);
});
afterAll(async () => {
  await api.close();
  await t.destroy();
});

const ago = (ms: number) => new Date(api.clock.now.getTime() - ms);
const lastSeen = async (id: string) =>
  (
    await t.platform
      .selectFrom('sessions')
      .select('last_seen_at')
      .where('id', '=', id)
      .executeTakeFirst()
  )?.last_seen_at;

it('accepts a valid session cookie', async () => {
  const p = await f.person();
  const { token } = await f.session(p.id);
  const res = await api.request({ method: 'GET', url: '/api/v1/me', token });
  expect(res.statusCode).not.toBe(401);
});

it('accepts the same token as a Bearer header (future native apps)', async () => {
  const p = await f.person();
  const { token } = await f.session(p.id);
  const res = await api.request({
    method: 'GET',
    url: '/api/v1/me',
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.statusCode).not.toBe(401);
});

it.each([
  ['no token', undefined],
  ['an unknown token', 'A'.repeat(43)],
])('rejects %s with 401 UNAUTHENTICATED', async (_label, token) => {
  const res = await api.request({ method: 'GET', url: '/api/v1/me', token });
  expect(res.statusCode).toBe(401);
  expect(res.json()).toMatchObject({ code: 'UNAUTHENTICATED' });
});

it('ends a session 30 days after it was created, even if active', async () => {
  const p = await f.person();
  const s = await f.session(p.id, { createdAt: ago(30 * DAY + MINUTE), lastSeenAt: ago(MINUTE) });
  const res = await api.request({ method: 'GET', url: '/api/v1/me', token: s.token });
  expect(res.statusCode).toBe(401);
  expect(await lastSeen(s.id)).toBeUndefined(); // expired sessions are deleted
});

it('ends a session after 7 days without activity', async () => {
  const p = await f.person();
  const s = await f.session(p.id, { createdAt: ago(8 * DAY), lastSeenAt: ago(7 * DAY + MINUTE) });
  const res = await api.request({ method: 'GET', url: '/api/v1/me', token: s.token });
  expect(res.statusCode).toBe(401);
});

it('keeps a session active just inside both limits', async () => {
  const p = await f.person();
  const s = await f.session(p.id, {
    createdAt: ago(30 * DAY - MINUTE),
    lastSeenAt: ago(7 * DAY - MINUTE),
  });
  const res = await api.request({ method: 'GET', url: '/api/v1/me', token: s.token });
  expect(res.statusCode).not.toBe(401);
});

it('updates last_seen_at at most once a minute', async () => {
  const p = await f.person();
  const recent = await f.session(p.id, { lastSeenAt: ago(30_000) });
  const before = await lastSeen(recent.id);
  await api.request({ method: 'GET', url: '/api/v1/me', token: recent.token });
  expect(await lastSeen(recent.id)).toEqual(before);

  const stale = await f.session(p.id, { lastSeenAt: ago(2 * MINUTE) });
  await api.request({ method: 'GET', url: '/api/v1/me', token: stale.token });
  expect(await lastSeen(stale.id)).toEqual(api.clock.now);
});
