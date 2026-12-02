import type { Schemas } from '@nc/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';

import { api } from '../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../api/errors';
import { useAuth } from '../auth/AuthProvider';
import {
  Button,
  FormError,
  Link,
  Notice,
  Page,
  PasswordField,
  Row,
  Stack,
  TextField,
} from '../components';

type Preview = { gymName: string; role: Schemas['GymRole']; email: string; accountExists: boolean };

/** Opening an emailed invitation link: FR-009, FR-010, FR-011. */
export function AcceptInvitationPage() {
  const token = useParams().token as string;
  const { me, loading, refresh, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [preview, setPreview] = useState<Preview | null | undefined>(undefined);
  const [declined, setDeclined] = useState(false);
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  useEffect(() => {
    void api
      .GET('/v1/invitations/{token}', { params: { path: { token } } })
      .then(({ data }) => setPreview(data ?? null));
  }, [token]);

  if (preview === undefined || loading) return null;
  if (preview === null) {
    return (
      <Page title="Invitation">
        <Notice>This invitation link is invalid or has expired. Ask your gym for a new one.</Notice>
      </Page>
    );
  }
  if (declined) {
    return (
      <Page title="Invitation">
        <Notice>You declined the invitation.</Notice>
      </Page>
    );
  }

  async function accept(body: Record<string, never> | NewPerson) {
    const { data, error } = await api.POST('/v1/invitations/{token}/accept', {
      params: { path: { token } },
      body,
    });
    if (!data) return setErrors(formErrorsFrom(error));
    await refresh();
    navigate('/', { replace: true });
  }

  async function decline() {
    const { response, error } = await api.POST('/v1/invitations/{token}/decline', {
      params: { path: { token } },
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setDeclined(true);
  }

  const role = preview.role === 'admin' ? 'an admin' : 'a participant';
  const signedInAsInvitee = me && me.profile.email.toLowerCase() === preview.email.toLowerCase();

  return (
    <Page title="Invitation">
      <p>
        You have been invited to join {preview.gymName} as {role}.
      </p>
      {!preview.accountExists ? (
        <NewPersonForm email={preview.email} errors={errors} onSubmit={accept} />
      ) : signedInAsInvitee ? (
        <Button onClick={() => void accept({})}>Accept</Button>
      ) : me ? (
        <Stack>
          <Notice>
            You are signed in as {me.profile.email}, but this invitation is for {preview.email}.
          </Notice>
          <Button variant="secondary" onClick={() => void signOut()}>
            Sign out
          </Button>
        </Stack>
      ) : (
        <Stack>
          <p>You already have an account for {preview.email}.</p>
          <Link to="/sign-in" state={{ from: location.pathname }}>
            Sign in to accept
          </Link>
        </Stack>
      )}
      <FormError>{errors.form}</FormError>
      <Row>
        <Button variant="secondary" onClick={() => void decline()}>
          Decline
        </Button>
      </Row>
    </Page>
  );
}

type NewPerson = { firstName: string; lastName: string; password: string };

function NewPersonForm({
  email,
  errors,
  onSubmit,
}: {
  email: string;
  errors: FormErrors;
  onSubmit(body: NewPerson): Promise<void>;
}) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void onSubmit({ firstName, lastName, password });
      }}
      noValidate
    >
      <Stack>
        <p>Create your account for {email}.</p>
        <TextField
          label="First name"
          autoComplete="given-name"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          error={errors.fields.firstName}
        />
        <TextField
          label="Last name"
          autoComplete="family-name"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          error={errors.fields.lastName}
        />
        <PasswordField
          label="Choose a password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.fields.password}
        />
        <Button type="submit">Accept and join</Button>
      </Stack>
    </form>
  );
}
