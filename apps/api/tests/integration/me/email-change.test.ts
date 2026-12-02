import { createTestApp, type TestApp } from '../../support/app';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { DEFAULT_PASSWORD, type Factories, factories } from '../../support/factories';

// Changing email only after confirming the new address: FR-030.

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

async function signedIn() {
  const person = await f.person();
  const { token } = await f.session(person.id);
  const requestChange = (newEmail: string, currentPassword = DEFAULT_PASSWORD) =>
    api.request({
      method: 'POST',
      url: '/api/v1/me/email-change',
      payload: { newEmail, currentPassword },
      token,
    });
  const email = async () =>
    (
      await t.platform
        .selectFrom('people')
        .select('email')
        .where('id', '=', person.id)
        .executeTakeFirstOrThrow()
    ).email;
  return { person, token, requestChange, email };
}

const linkSentTo = (address: string) =>
  /\/confirm-email\/([A-Za-z0-9_-]{43})/.exec(api.email.to(address).at(-1)?.text ?? '')?.[1] ?? '';
const confirm = (token: string) =>
  api.request({ method: 'POST', url: '/api/v1/auth/email-confirmations', payload: { token } });

it('US6-3: nothing changes until the link sent to the new address is used', async () => {
  const { person, requestChange, email } = await signedIn();
  const res = await requestChange('fresh@new.test');
  expect([res.statusCode, res.body]).toEqual([202, '']);
  expect(await email()).toBe(person.email);
  expect(api.email.to('fresh@new.test').at(-1)?.subject).toBe('Confirm your new email address');

  const token = linkSentTo('fresh@new.test');
  expect((await confirm(token)).statusCode).toBe(204);
  expect(await email()).toBe('fresh@new.test');
  expect((await confirm(token)).statusCode).toBe(400);
});

it('a wrong current password → 403 and no email', async () => {
  const { requestChange } = await signedIn();
  const res = await requestChange('nope@new.test', 'wrong-password-123');
  expect(res.statusCode).toBe(403);
  expect(res.json()).toMatchObject({ code: 'WRONG_PASSWORD' });
  expect(api.email.to('nope@new.test')).toEqual([]);
});

it('an address already registered is accepted at request time and refused at confirmation', async () => {
  const taken = await f.person({ email: 'taken@new.test' });
  const { person, requestChange, email } = await signedIn();
  expect((await requestChange('taken@new.test')).statusCode).toBe(202);

  const res = await confirm(linkSentTo('taken@new.test'));
  expect(res.statusCode).toBe(400);
  expect(res.json().fieldErrors.token).toMatch(/already used by another account/);
  expect(await email()).toBe(person.email);
  expect(taken.email).toBe('taken@new.test');
});

it('a newer request replaces the older link', async () => {
  const { requestChange, email } = await signedIn();
  await requestChange('first@new.test');
  await requestChange('second@new.test');
  expect((await confirm(linkSentTo('first@new.test'))).statusCode).toBe(400);
  expect((await confirm(linkSentTo('second@new.test'))).statusCode).toBe(204);
  expect(await email()).toBe('second@new.test');
});

it('returns 502 when the email cannot be sent', async () => {
  const { requestChange } = await signedIn();
  api.email.failNext = true;
  const res = await requestChange('down@new.test');
  expect(res.statusCode).toBe(502);
  expect(res.json()).toMatchObject({ code: 'EMAIL_FAILED' });
});

it('validates the body and requires a session', async () => {
  const { token } = await signedIn();
  const bad = await api.request({
    method: 'POST',
    url: '/api/v1/me/email-change',
    payload: { newEmail: 'nope', currentPassword: '' },
    token,
  });
  expect(bad.statusCode).toBe(400);
  expect(Object.keys(bad.json().fieldErrors)).toEqual(
    expect.arrayContaining(['newEmail', 'currentPassword']),
  );
  const anon = await api.request({
    method: 'POST',
    url: '/api/v1/me/email-change',
    payload: { newEmail: 'a@b.test', currentPassword: 'x' },
  });
  expect(anon.statusCode).toBe(401);
});
