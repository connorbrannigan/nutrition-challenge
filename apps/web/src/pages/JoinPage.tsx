import { type FormEvent, useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router';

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
  Stack,
  TextField,
} from '../components';

/** Opening a gym's join link (FR-035, FR-037, FR-038). */
export function JoinPage() {
  const token = useParams().token as string;
  const { me, loading } = useAuth();
  const location = useLocation();
  const [gymName, setGymName] = useState<string | null>();
  const [done, setDone] = useState<string>();
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  useEffect(() => {
    void api
      .GET('/v1/join/{token}', { params: { path: { token } } })
      .then(({ data }) => setGymName(data?.gymName ?? null));
  }, [token]);

  if (gymName === undefined || loading) return null;
  if (gymName === null) {
    return (
      <Page title="Join a gym">
        <Notice>This join link is not valid. Ask your gym for a new one.</Notice>
      </Page>
    );
  }
  if (done) {
    return (
      <Page title={`Join ${gymName}`}>
        <Notice>{done}</Notice>
      </Page>
    );
  }

  async function request() {
    const { data, error } = await api.POST('/v1/join/{token}/requests', {
      params: { path: { token } },
    });
    if (!data) return setErrors(formErrorsFrom(error));
    setDone(`Your request to join ${gymName} was sent. An admin will review it.`);
  }

  async function signUp(body: SignUp) {
    const { response, error } = await api.POST('/v1/join/{token}/sign-up', {
      params: { path: { token } },
      body,
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setDone(`Check your email (${body.email}) to continue. The link we sent expires in 24 hours.`);
  }

  return (
    <Page title={`Join ${gymName}`}>
      {me ? (
        <Stack>
          <p>
            Ask to join {gymName} as {me.profile.email}. An admin will review your request.
          </p>
          <Button onClick={() => void request()}>Request to join</Button>
        </Stack>
      ) : (
        <Stack>
          <SignUpForm errors={errors} onSubmit={signUp} />
          <p>
            Already have an account?{' '}
            <Link to="/sign-in" state={{ from: location.pathname }}>
              Sign in to join
            </Link>
          </p>
        </Stack>
      )}
      <FormError>{errors.form}</FormError>
    </Page>
  );
}

type SignUp = { firstName: string; lastName: string; email: string; password: string };

function SignUpForm({
  errors,
  onSubmit,
}: {
  errors: FormErrors;
  onSubmit(body: SignUp): Promise<void>;
}) {
  const [body, setBody] = useState<SignUp>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
  });
  const field = (name: keyof SignUp) => ({
    value: body[name],
    onChange: (e: { target: { value: string } }) => setBody({ ...body, [name]: e.target.value }),
    error: errors.fields[name],
  });

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void onSubmit(body);
      }}
      noValidate
    >
      <Stack>
        <TextField label="First name" autoComplete="given-name" {...field('firstName')} />
        <TextField label="Last name" autoComplete="family-name" {...field('lastName')} />
        <TextField label="Email" type="email" autoComplete="email" {...field('email')} />
        <PasswordField
          label="Choose a password"
          autoComplete="new-password"
          {...field('password')}
        />
        <Button type="submit">Sign up and ask to join</Button>
      </Stack>
    </form>
  );
}
