import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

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

let ip = 0;
const signIn = (email: string, password: string) =>
  api.request({
    method: 'POST',
    url: '/api/v1/auth/sign-in',
    payload: { email, password },
    remoteAddress: `10.0.0.${++ip}`, // keep per-source limits out of these tests
  });

describe('US1-1 / FR-015: correct credentials', () => {
  it('signs in, returns Me with the gym, and sets a secure session cookie', async () => {
    const gym = await f.gym({ name: 'Demo Gym' });
    const p = await f.member(gym.id, 'admin');

    const res = await signIn(p.email, DEFAULT_PASSWORD);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      personId: p.id,
      gyms: [{ gymId: gym.id, name: 'Demo Gym', role: 'admin' }],
    });
    const cookie = res.cookies.find((c) => c.name === 'session');
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
    expect(cookie?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('issues a cookie that works for later requests', async () => {
    const p = await f.person();
    const res = await signIn(p.email, DEFAULT_PASSWORD);
    const token = res.cookies.find((c) => c.name === 'session')?.value;
    const me = await api.request({ method: 'GET', url: '/api/v1/me', token });
    expect(me.statusCode).toBe(200);
  });

  it('matches the email case-insensitively', async () => {
    const p = await f.person({ email: 'Mixed.Case@Example.com' });
    const res = await signIn('mixed.case@example.COM', DEFAULT_PASSWORD);
    expect(res.json().personId).toBe(p.id);
  });
});

describe('US1-2 / FR-016: one generic failure', () => {
  it('gives the same 401 for a wrong password, an unknown email and an unconfirmed account', async () => {
    const p = await f.person();
    const unconfirmed = await f.person({ confirmed: false });

    const wrongPassword = await signIn(p.email, 'not-the-password');
    const unknownEmail = await signIn('nobody@example.com', DEFAULT_PASSWORD);
    const notConfirmed = await signIn(unconfirmed.email, DEFAULT_PASSWORD);

    for (const res of [wrongPassword, unknownEmail, notConfirmed]) {
      expect(res.statusCode).toBe(401);
      expect(res.cookies).toEqual([]);
    }
    expect(unknownEmail.json()).toEqual(wrongPassword.json());
    expect(notConfirmed.json()).toEqual(wrongPassword.json());
  });
});
