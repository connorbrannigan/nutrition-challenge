import { createTestApp, type TestApp } from '../support/app';
import { createTestDatabase, type TestDatabase } from '../support/db';
import { type Factories, factories } from '../support/factories';

// Error shapes for gym-admin and join operations. Bodies are also checked against the contract
// by the request helper on every call.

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

const errorOf = (code: string) => ({ code, message: expect.any(String) });

async function admin() {
  const gym = await f.gym();
  const person = await f.member(gym.id, 'admin');
  return { gym, person, token: (await f.session(person.id)).token };
}

it.each([
  ['LAST_ADMIN', 'PATCH', 'members/self', { role: 'participant' }],
  ['CANNOT_REMOVE_SELF', 'DELETE', 'members/self', undefined],
] as const)('409 %s is a plain error', async (code, method, path, payload) => {
  const { gym, person, token } = await admin();
  const url = `/api/v1/gyms/${gym.id}/${path.replace('self', person.id)}`;
  const res = await api.request({ method, url, payload, token });
  expect(res.statusCode).toBe(409);
  expect(res.json()).toEqual(errorOf(code));
});

it('409 ALREADY_MEMBER / ALREADY_INVITED and 502 EMAIL_FAILED on createInvitation', async () => {
  const { gym, person, token } = await admin();
  const url = `/api/v1/gyms/${gym.id}/invitations`;
  const invite = (email: string) =>
    api.request({ method: 'POST', url, payload: { email, role: 'participant' }, token });

  expect((await invite(person.email)).json()).toEqual(errorOf('ALREADY_MEMBER'));
  await invite('new@x.test');
  expect((await invite('new@x.test')).json()).toEqual(errorOf('ALREADY_INVITED'));
  api.email.failNext = true;
  const failed = await invite('down@x.test');
  expect(failed.statusCode).toBe(502);
  expect(failed.json()).toEqual(errorOf('EMAIL_FAILED'));
});

it('409 ADMIN_CANNOT_LEAVE, ALREADY_PENDING and ALREADY_MEMBER are plain errors', async () => {
  const { gym, token } = await admin();
  const leave = await api.request({
    method: 'DELETE',
    url: `/api/v1/me/memberships/${gym.id}`,
    token,
  });
  expect(leave.json()).toEqual(errorOf('ADMIN_CANNOT_LEAVE'));

  const link = await f.joinLink(gym.id);
  const url = `/api/v1/join/${link.token}/requests`;
  expect((await api.request({ method: 'POST', url, token })).json()).toEqual(
    errorOf('ALREADY_MEMBER'),
  );
  const other = (await f.session((await f.person()).id)).token;
  await api.request({ method: 'POST', url, token: other });
  const again = await api.request({ method: 'POST', url, token: other });
  expect(again.json()).toEqual(errorOf('ALREADY_PENDING'));
});

it('confirmEmail 400 carries fieldErrors', async () => {
  const res = await api.request({
    method: 'POST',
    url: '/api/v1/auth/email-confirmations',
    payload: { token: 'A'.repeat(43) },
  });
  expect(res.statusCode).toBe(400);
  expect(res.json()).toEqual({
    ...errorOf('VALIDATION_FAILED'),
    fieldErrors: { token: expect.any(String) },
  });
});
