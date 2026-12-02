import type { Schemas } from '@nc/contracts';
import { type FormEvent, useEffect, useState } from 'react';

import { api } from '../../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../../api/errors';
import { Button, FormError, Link, List, ListItem, Page, Stack, TextField } from '../../components';
import { AppHeader } from '../../components/AppHeader';

type Orchestrator = Schemas['Orchestrator'];

/** FR-013, FR-014: orchestrators add and remove each other. */
export function OrchestratorsPage() {
  const [orchestrators, setOrchestrators] = useState<Orchestrator[]>([]);
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  useEffect(() => {
    void api.GET('/v1/platform/orchestrators').then(({ data }) => setOrchestrators(data ?? []));
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    const { data, error } = await api.POST('/v1/platform/orchestrators', { body: { email } });
    if (!data) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setEmail('');
    setOrchestrators((all) => [...all.filter((o) => o.personId !== data.personId), data]);
  }

  async function remove(personId: string) {
    const { error, response } = await api.DELETE('/v1/platform/orchestrators/{personId}', {
      params: { path: { personId } },
    });
    if (!response.ok) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setOrchestrators((all) => all.filter((o) => o.personId !== personId));
  }

  return (
    <Page title="Orchestrators" header={<AppHeader title="Platform" />}>
      <Link to="/platform/gyms">Back to gyms</Link>
      <List>
        {orchestrators.map((o) => (
          <ListItem key={o.personId}>
            <span>{o.email}</span>
            <Button variant="secondary" onClick={() => void remove(o.personId)}>
              Remove
            </Button>
          </ListItem>
        ))}
      </List>
      <form onSubmit={add} noValidate>
        <Stack>
          <TextField
            label="Email of an existing account"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.fields.email}
          />
          <Button type="submit">Add orchestrator</Button>
        </Stack>
      </form>
      <FormError>{errors.form}</FormError>
    </Page>
  );
}
