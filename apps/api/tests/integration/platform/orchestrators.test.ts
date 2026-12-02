import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// FR-013, FR-014.

let t: TestDatabase;
let f: Factories;
let api: TestApp;
let me: { id: string; email: string };
let token: string;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
  api = await createTestApp(t);
  me = await f.person({ isOrchestrator: true, email: 'first.orch@platform.test' });
  token = (await f.session(me.id)).token;
});
afterAll(async () => {
  await api.close();
  await t.destroy();
});

const isOrchestrator = async (id: string) =>
  (
    await t.platform
      .selectFrom('people')
      .select('is_orchestrator')
      .where('id', '=', id)
      .executeTakeFirstOrThrow()
  ).is_orchestrator;

it('lists orchestrators with email only', async () => {
  const res = await api.request({ method: 'GET', url: '/api/v1/platform/orchestrators', token });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toContainEqual({ personId: me.id, email: 'first.orch@platform.test' });
});

it('adds an existing confirmed account (FR-014)', async () => {
  const p = await f.person({ email: 'second.orch@platform.test' });
  const res = await api.request({
    method: 'POST',
    url: '/api/v1/platform/orchestrators',
    payload: { email: 'SECOND.orch@platform.test' },
    token,
  });
  expect(res.statusCode).toBe(201);
  expect(res.json()).toEqual({ personId: p.id, email: 'second.orch@platform.test' });
  expect(await isOrchestrator(p.id)).toBe(true);
});

it.each([
  ['an unknown email', 'nobody@platform.test', false],
  ['an unconfirmed account', 'unconfirmed@platform.test', true],
])('returns 404 for %s', async (_label, email, create) => {
  if (create) await f.person({ email, confirmed: false });
  const res = await api.request({
    method: 'POST',
    url: '/api/v1/platform/orchestrators',
    payload: { email },
    token,
  });
  expect(res.statusCode).toBe(404);
});

it('rejects an invalid email with 400', async () => {
  const res = await api.request({
    method: 'POST',
    url: '/api/v1/platform/orchestrators',
    payload: { email: 'nope' },
    token,
  });
  expect(res.statusCode).toBe(400);
});

it('removes another orchestrator', async () => {
  const other = await f.person({ isOrchestrator: true });
  const res = await api.request({
    method: 'DELETE',
    url: `/api/v1/platform/orchestrators/${other.id}`,
    token,
  });
  expect(res.statusCode).toBe(204);
  expect(await isOrchestrator(other.id)).toBe(false);
});

it('returns 404 when the person is not an orchestrator', async () => {
  const p = await f.person();
  const res = await api.request({
    method: 'DELETE',
    url: `/api/v1/platform/orchestrators/${p.id}`,
    token,
  });
  expect(res.statusCode).toBe(404);
});

it('never removes the last orchestrator (FR-013)', async () => {
  await t.platform
    .updateTable('people')
    .set({ is_orchestrator: false })
    .where('id', '!=', me.id)
    .execute();
  const res = await api.request({
    method: 'DELETE',
    url: `/api/v1/platform/orchestrators/${me.id}`,
    token,
  });
  expect(res.statusCode).toBe(409);
  expect(res.json()).toMatchObject({ code: 'LAST_ORCHESTRATOR' });
  expect(await isOrchestrator(me.id)).toBe(true);
});
