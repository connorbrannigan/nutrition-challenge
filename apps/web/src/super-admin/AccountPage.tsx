import type { SuperAdmin } from '@nc/contracts';
import { Card, Flex, Heading, SegmentedControl } from '@radix-ui/themes';
import { type FormEvent, useId, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { Notice } from '../components/Notice.tsx';
import { type ThemeChoice, useThemeChoice } from '../theme.tsx';

// Matches FR-005; the API checks it too and has the final say.
const PASSWORD_RULES =
  'Use 12 to 128 characters, with an uppercase letter, a lowercase letter and a number. ' +
  'You can also use - ! @ # $ % ^ & * _ + = . ? , : ; ~';

type Outcome = { saved: true } | { saved: false; failure: Failure } | undefined;

function DetailsForm({
  superAdmin,
  onSaved,
}: {
  superAdmin: SuperAdmin;
  onSaved: (superAdmin: SuperAdmin) => void;
}) {
  const headingId = useId();
  const [details, setDetails] = useState(superAdmin);
  const [outcome, setOutcome] = useState<Outcome>();
  const [busy, setBusy] = useState(false);
  const failure = outcome?.saved === false ? outcome.failure : undefined;
  const set = (field: keyof SuperAdmin) => (value: string) =>
    setDetails((current) => ({ ...current, [field]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api.updateProfile(details);
    setBusy(false);
    if (result.ok) {
      setDetails(result.body);
      setOutcome({ saved: true });
      onSaved(result.body);
    } else {
      setOutcome({ saved: false, failure: result.error });
    }
  }

  return (
    <form aria-labelledby={headingId} onSubmit={submit} noValidate>
      <Heading as="h2" id={headingId} size="4">
        Your details
      </Heading>
      {outcome?.saved && <Notice tone="info">Your details are saved.</Notice>}
      {failure && <Notice tone="error">{failure.message}</Notice>}
      <Field
        label="First name"
        autoComplete="given-name"
        value={details.firstName}
        onChange={set('firstName')}
        error={failure?.fields?.firstName}
      />
      <Field
        label="Last name"
        autoComplete="family-name"
        value={details.lastName}
        onChange={set('lastName')}
        error={failure?.fields?.lastName}
      />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        value={details.email}
        onChange={set('email')}
        error={failure?.fields?.email}
      />
      <Button type="submit" disabled={busy}>
        Save details
      </Button>
    </form>
  );
}

function PasswordForm() {
  const headingId = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [outcome, setOutcome] = useState<Outcome>();
  const [busy, setBusy] = useState(false);
  const failure = outcome?.saved === false ? outcome.failure : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api.changePassword({ currentPassword, newPassword });
    setBusy(false);
    if (result.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setOutcome({ saved: true });
    } else {
      setOutcome({ saved: false, failure: result.error });
    }
  }

  return (
    <form aria-labelledby={headingId} onSubmit={submit} noValidate>
      <Heading as="h2" id={headingId} size="4">
        Change password
      </Heading>
      {outcome?.saved && (
        <Notice tone="info">
          Your password is changed. You&apos;re still signed in here; other devices are signed out.
        </Notice>
      )}
      {failure && <Notice tone="error">{failure.message}</Notice>}
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={setCurrentPassword}
        error={failure?.fields?.currentPassword}
      />
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        value={newPassword}
        onChange={setNewPassword}
        hint={PASSWORD_RULES}
        error={failure?.fields?.newPassword}
      />
      <Button type="submit" disabled={busy}>
        Change password
      </Button>
    </form>
  );
}

/** Light, dark or the device's setting, for every page (FR-026). */
function ThemeForm() {
  const headingId = useId();
  const { choice, setChoice } = useThemeChoice();
  return (
    <section aria-labelledby={headingId}>
      <Flex direction="column" gap="3">
        <Heading as="h2" id={headingId} size="4">
          Theme
        </Heading>
        <SegmentedControl.Root
          size="3"
          aria-label="Theme"
          value={choice}
          onValueChange={(value) => setChoice(value as ThemeChoice)}
        >
          <SegmentedControl.Item value="light">Light</SegmentedControl.Item>
          <SegmentedControl.Item value="dark">Dark</SegmentedControl.Item>
          <SegmentedControl.Item value="device">Match device</SegmentedControl.Item>
        </SegmentedControl.Root>
      </Flex>
    </section>
  );
}

/** A super-admin's own details, password and theme (FR-023, FR-024, FR-026). */
export function AccountPage({
  superAdmin,
  onSaved,
  onBack,
}: {
  superAdmin: SuperAdmin;
  onSaved: (superAdmin: SuperAdmin) => void;
  onBack: () => void;
}) {
  return (
    <Flex direction="column" gap="4">
      <Heading as="h1" size="6">
        Your account
      </Heading>
      <Card size="3">
        <DetailsForm superAdmin={superAdmin} onSaved={onSaved} />
      </Card>
      <Card size="3">
        <PasswordForm />
      </Card>
      <Card size="3">
        <ThemeForm />
      </Card>
      <div>
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
      </div>
    </Flex>
  );
}
