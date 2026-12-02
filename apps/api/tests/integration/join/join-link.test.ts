import { generateToken } from '../../../src/security/tokens';
import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// A gym's join link: FR-036, FR-042.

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

const tokenOf = (url: string) => url.split('/join/')[1] ?? '';
const open = (token: string) => api.request({ method: 'GET', url: `/api/v1/join/${token}` });

async function adminOf(gymName?: string) {
  const gym = await f.gym(gymName ? { name: gymName } : {});
  const admin = await f.member(gym.id, 'admin');
  const { token } = await f.session(admin.id);
  const call = (method: 'GET' | 'POST' | 'DELETE') =>
    api.request({ method, url: `/api/v1/gyms/${gym.id}/join-link`, token });
  return { gym, call };
}

it('US3-11: turning the link on returns a URL that opens to the gym name', async () => {
  const { call } = await adminOf('Link Gym');
  expect((await call('GET')).json()).toEqual({ active: false });

  const res = await call('POST');
  expect(res.statusCode).toBe(201);
  expect(res.json()).toEqual({
    url: expect.stringMatching(/^http:\/\/localhost:5173\/join\/[A-Za-z0-9_-]{43}$/),
    createdAt: expect.any(String),
  });
  expect((await call('GET')).json()).toEqual({ active: true, createdAt: res.json().createdAt });
  const opened = await open(tokenOf(res.json().url));
  expect(opened.statusCode).toBe(200);
  expect(opened.json()).toEqual({ gymName: 'Link Gym' });
});

it('replacing the link disables the old one immediately', async () => {
  const { call } = await adminOf();
  const first = tokenOf((await call('POST')).json().url);
  const second = tokenOf((await call('POST')).json().url);
  expect((await open(first)).statusCode).toBe(404);
  expect((await open(second)).statusCode).toBe(200);
});

it('turning the link off disables it', async () => {
  const { call } = await adminOf();
  const token = tokenOf((await call('POST')).json().url);
  expect((await call('DELETE')).statusCode).toBe(204);
  expect((await call('GET')).json()).toEqual({ active: false });
  expect((await open(token)).statusCode).toBe(404);
});

it('FR-042: invalid, disabled and inactive-gym links give the same 404', async () => {
  const disabled = await f.joinLink((await f.gym()).id, { disabledAt: new Date() });
  const inactive = await f.joinLink((await f.gym({ status: 'inactive' })).id);
  const bodies = [];
  for (const token of [generateToken().token, disabled.token, inactive.token]) {
    const res = await open(token);
    expect(res.statusCode).toBe(404);
    bodies.push(res.body);
  }
  expect(new Set(bodies).size).toBe(1);
  expect((await open('short')).statusCode).toBe(400);
});

it('only admins manage the link', async () => {
  const { gym } = await adminOf();
  const pat = await f.member(gym.id);
  const { token } = await f.session(pat.id);
  const url = `/api/v1/gyms/${gym.id}/join-link`;
  for (const method of ['GET', 'POST', 'DELETE'] as const) {
    expect((await api.request({ method, url, token })).statusCode).toBe(404);
    expect((await api.request({ method, url })).statusCode).toBe(401);
  }
});
