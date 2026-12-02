import type { Schemas } from '@nc/contracts';
import { type FormEvent, useEffect, useState } from 'react';

import { api } from '../../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../../api/errors';
import {
  Button,
  Card,
  FormError,
  Link,
  Muted,
  Notice,
  Page,
  Row,
  Stack,
  TextField,
} from '../../components';
import { AppHeader } from '../../components/AppHeader';

type Gym = Schemas['GymSummary'];

/** Orchestrator gym management: US2-1 to US2-4 and US2-6. */
export function GymsPage() {
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    void api.GET('/v1/platform/gyms').then(({ data }) => setGyms(data ?? []));
  }, []);

  const replace = (gym: Gym) => setGyms((all) => all.map((g) => (g.id === gym.id ? gym : g)));

  return (
    <Page title="Gyms" header={<AppHeader title="Platform" />}>
      <Link to="/platform/orchestrators">Manage orchestrators</Link>
      {notice && <Notice>{notice}</Notice>}
      <CreateGymForm
        onCreated={(gym, adminEmail) => {
          setGyms((all) => [...all, gym].sort((a, b) => a.name.localeCompare(b.name)));
          setNotice(`${gym.name} created. An invitation was sent to ${adminEmail}.`);
        }}
      />
      {gyms.map((gym) => (
        <GymCard key={gym.id} gym={gym} onChange={replace} onNotice={setNotice} />
      ))}
    </Page>
  );
}

function CreateGymForm({ onCreated }: { onCreated(gym: Gym, adminEmail: string): void }) {
  const [name, setName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { data, error } = await api.POST('/v1/platform/gyms', { body: { name, adminEmail } });
    if (!data) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setName('');
    setAdminEmail('');
    onCreated(data, adminEmail);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Stack>
        <h2>Create a gym</h2>
        <TextField
          label="Gym name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.fields.name}
        />
        <TextField
          label="First admin email"
          type="email"
          value={adminEmail}
          onChange={(e) => setAdminEmail(e.target.value)}
          error={errors.fields.adminEmail}
        />
        <FormError>{errors.form}</FormError>
        <Button type="submit">Create gym</Button>
      </Stack>
    </form>
  );
}

function GymCard({
  gym,
  onChange,
  onNotice,
}: {
  gym: Gym;
  onChange(gym: Gym): void;
  onNotice(message: string): void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(gym.name);
  const [adminEmail, setAdminEmail] = useState('');
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function update(body: { name?: string; status?: 'active' | 'inactive' }) {
    const { data, error } = await api.PATCH('/v1/platform/gyms/{gymId}', {
      params: { path: { gymId: gym.id } },
      body,
    });
    if (!data) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setRenaming(false);
    onChange(data);
  }

  async function inviteAdmin(event: FormEvent) {
    event.preventDefault();
    const { error, response } = await api.POST('/v1/platform/gyms/{gymId}/admin-invitations', {
      params: { path: { gymId: gym.id } },
      body: { email: adminEmail },
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setAdminEmail('');
    onNotice(`An invitation was sent to ${adminEmail}.`);
  }

  const admins =
    gym.adminCount === 0
      ? 'No admin yet'
      : `${gym.adminCount} admin${gym.adminCount === 1 ? '' : 's'}: ${gym.adminEmails.join(', ')}`;

  return (
    <Card title={gym.name}>
      <Muted>{gym.status === 'active' ? 'Active' : 'Inactive'}</Muted>
      <Muted>{admins}</Muted>
      {renaming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void update({ name: newName });
          }}
          noValidate
        >
          <Stack>
            <TextField
              label="New name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              error={errors.fields.name}
            />
            <Row>
              <Button type="submit">Save name</Button>
              <Button variant="secondary" onClick={() => setRenaming(false)}>
                Cancel
              </Button>
            </Row>
          </Stack>
        </form>
      ) : (
        <Row>
          <Button variant="secondary" onClick={() => setRenaming(true)}>
            Rename
          </Button>
          <Button
            variant="secondary"
            onClick={() => void update({ status: gym.status === 'active' ? 'inactive' : 'active' })}
          >
            {gym.status === 'active' ? 'Deactivate' : 'Reactivate'}
          </Button>
        </Row>
      )}
      {gym.adminCount === 0 && (
        <form onSubmit={inviteAdmin} noValidate>
          <Stack>
            <TextField
              label="Admin email"
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              error={errors.fields.email}
            />
            <Button type="submit">Invite admin</Button>
          </Stack>
        </form>
      )}
      <FormError>{errors.form}</FormError>
    </Card>
  );
}
