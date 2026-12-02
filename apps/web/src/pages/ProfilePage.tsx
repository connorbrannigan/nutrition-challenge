import { type FormEvent, useState } from 'react';

import { api } from '../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../api/errors';
import { useAuth } from '../auth/AuthProvider';
import {
  Button,
  Card,
  FormError,
  Link,
  Notice,
  Page,
  PasswordField,
  Stack,
  TextField,
} from '../components';
import { AppHeader } from '../components/AppHeader';
import { DeleteAccountSection } from './DeleteAccountSection';

/** One profile across all gyms (FR-027 to FR-030), password change (US6-4), deletion (US7). */
export function ProfilePage() {
  const { me } = useAuth();
  if (!me) return null;
  return (
    <Page title="Profile" header={<AppHeader />}>
      <Link to="/my-gyms">My gyms</Link>
      <NamesForm firstName={me.profile.firstName} lastName={me.profile.lastName} />
      <EmailForm email={me.profile.email} />
      <PasswordForm />
      <DeleteAccountSection />
    </Page>
  );
}

function NamesForm(props: { firstName: string; lastName: string }) {
  const { refresh } = useAuth();
  const [names, setNames] = useState(props);
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { data, error } = await api.PATCH('/v1/me/profile', { body: names });
    if (!data) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setNames({ firstName: data.firstName, lastName: data.lastName });
    setSaved(true);
    await refresh();
  }

  return (
    <Card title="Your name">
      <form onSubmit={submit} noValidate>
        <Stack>
          <TextField
            label="First name"
            autoComplete="given-name"
            value={names.firstName}
            onChange={(e) => setNames({ ...names, firstName: e.target.value })}
            error={errors.fields.firstName}
          />
          <TextField
            label="Last name"
            autoComplete="family-name"
            value={names.lastName}
            onChange={(e) => setNames({ ...names, lastName: e.target.value })}
            error={errors.fields.lastName}
          />
          {saved && <Notice>Your name was saved.</Notice>}
          <FormError>{errors.form}</FormError>
          <Button type="submit">Save name</Button>
        </Stack>
      </form>
    </Card>
  );
}

function EmailForm({ email }: { email: string }) {
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sentTo, setSentTo] = useState<string>();
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { response, error } = await api.POST('/v1/me/email-change', {
      body: { newEmail, currentPassword: password },
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setSentTo(newEmail);
    setNewEmail('');
    setPassword('');
  }

  return (
    <Card title="Email">
      <p>Your email is {email}.</p>
      <form onSubmit={submit} noValidate>
        <Stack>
          <TextField
            label="New email"
            type="email"
            autoComplete="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            error={errors.fields.newEmail}
          />
          <PasswordField
            label="Current password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.fields.currentPassword}
          />
          {sentTo && (
            <Notice>
              We sent a link to {sentTo}. Your email changes when you open it (within 24 hours).
            </Notice>
          )}
          <FormError>{errors.form}</FormError>
          <Button type="submit">Change email</Button>
        </Stack>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [changed, setChanged] = useState(false);
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { response, error } = await api.POST('/v1/me/password', {
      body: { currentPassword: current, newPassword: next },
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setChanged(true);
    setCurrent('');
    setNext('');
  }

  return (
    <Card title="Password">
      <form onSubmit={submit} noValidate>
        <Stack>
          <PasswordField
            label="Current password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            error={errors.fields.currentPassword}
          />
          <PasswordField
            label="New password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            error={errors.fields.newPassword}
          />
          {changed && <Notice>Your password was changed. Other devices were signed out.</Notice>}
          <FormError>{errors.form}</FormError>
          <Button type="submit">Change password</Button>
        </Stack>
      </form>
    </Card>
  );
}
