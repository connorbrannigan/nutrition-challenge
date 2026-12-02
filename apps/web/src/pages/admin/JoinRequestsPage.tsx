import type { Schemas } from '@nc/contracts';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';

import { api } from '../../api/client';
import { formErrorsFrom } from '../../api/errors';
import { useAuth } from '../../auth/AuthProvider';
import {
  Button,
  FormError,
  Link,
  List,
  ListItem,
  Muted,
  Notice,
  Page,
  Row,
} from '../../components';
import { AppHeader } from '../../components/AppHeader';

type JoinRequest = Schemas['JoinRequest'];

/** Admins approve or reject join-link requests (US3-10, FR-039, FR-040). */
export function JoinRequestsPage() {
  const gymId = useParams().gymId as string;
  const { me } = useAuth();
  const gym = me?.gyms.find((g) => g.gymId === gymId);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    void api
      .GET('/v1/gyms/{gymId}/join-requests', { params: { path: { gymId } } })
      .then(({ data }) => setRequests(data ?? []));
  }, [gymId]);

  async function decide(request: JoinRequest, decision: 'approve' | 'reject') {
    const params = { path: { gymId, requestId: request.id } };
    const { error, response } =
      decision === 'approve'
        ? await api.POST('/v1/gyms/{gymId}/join-requests/{requestId}/approve', { params })
        : await api.POST('/v1/gyms/{gymId}/join-requests/{requestId}/reject', { params });
    if (!response.ok) return setError(formErrorsFrom(error).form);
    setError(undefined);
    const name = `${request.firstName} ${request.lastName}`;
    setNotice(
      decision === 'approve' ? `${name} joined the gym.` : `${name}'s request was rejected.`,
    );
    setRequests((all) => all.filter((r) => r.id !== request.id));
  }

  return (
    <Page title="Join requests" header={<AppHeader title={gym?.name} />}>
      <Link to={`/g/${gymId}/members`}>Back to members</Link>
      {notice && <Notice>{notice}</Notice>}
      <FormError>{error}</FormError>
      {requests.length === 0 && <Muted>No requests are waiting.</Muted>}
      <List>
        {requests.map((r) => (
          <ListItem key={r.id}>
            <span>
              {r.firstName} {r.lastName} · {r.email}
            </span>
            <Row>
              <Button onClick={() => void decide(r, 'approve')}>Approve</Button>
              <Button variant="secondary" onClick={() => void decide(r, 'reject')}>
                Reject
              </Button>
            </Row>
          </ListItem>
        ))}
      </List>
    </Page>
  );
}
