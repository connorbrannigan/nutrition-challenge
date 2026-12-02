import type { Schemas } from '@nc/contracts';
import { useState } from 'react';

import { api } from '../api/client';
import { formErrorsFrom } from '../api/errors';
import { useAuth } from '../auth/AuthProvider';
import {
  Button,
  Card,
  FormError,
  Link,
  List,
  ListItem,
  Muted,
  Notice,
  Page,
  Row,
} from '../components';
import { AppHeader } from '../components/AppHeader';

type Result = { error?: Schemas['Error']; response: Response };

/** The person's gyms, invitations and join requests (FR-010, FR-039, FR-044, US1-5). */
export function MyGymsPage() {
  const { me, refresh } = useAuth();
  const [error, setError] = useState<string>();
  if (!me) return null;

  async function run(action: Promise<Result>) {
    const { error, response } = await action;
    if (!response.ok) return setError(formErrorsFrom(error).form);
    setError(undefined);
    await refresh();
  }

  const invitation = (invitationId: string) => ({ params: { path: { invitationId } } });

  return (
    <Page title="My gyms" header={<AppHeader />}>
      <FormError>{error}</FormError>
      {me.gyms.length === 0 ? (
        <Notice>
          You are not a member of any active gym. Ask your gym for an invitation or a join link.
        </Notice>
      ) : (
        <List>
          {me.gyms.map((g) => (
            <ListItem key={g.gymId}>
              <Link to={`/g/${g.gymId}`}>{g.name}</Link>
              {g.role === 'admin' ? (
                <Muted>Admin. To leave, ask another admin to change your role.</Muted>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() =>
                    void run(
                      api.DELETE('/v1/me/memberships/{gymId}', {
                        params: { path: { gymId: g.gymId } },
                      }),
                    )
                  }
                >
                  Leave
                </Button>
              )}
            </ListItem>
          ))}
        </List>
      )}

      {me.invitations.map((i) => (
        <Card key={i.id} title={`Invitation to ${i.gymName}`}>
          <Muted>You are invited as {i.role === 'admin' ? 'an admin' : 'a participant'}.</Muted>
          <Row>
            <Button
              onClick={() =>
                void run(api.POST('/v1/me/invitations/{invitationId}/accept', invitation(i.id)))
              }
            >
              Accept
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                void run(api.POST('/v1/me/invitations/{invitationId}/decline', invitation(i.id)))
              }
            >
              Decline
            </Button>
          </Row>
        </Card>
      ))}

      {me.joinRequests.map((r) => (
        <Notice key={r.id}>
          {r.status === 'pending'
            ? `Your request to join ${r.gymName} is waiting for an admin to approve it.`
            : `Your request to join ${r.gymName} was not approved.`}
        </Notice>
      ))}
    </Page>
  );
}
