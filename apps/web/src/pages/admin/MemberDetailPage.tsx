import type { Schemas } from '@nc/contracts';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';

import { api } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { Link, Muted, Notice, Page } from '../../components';
import { AppHeader } from '../../components/AppHeader';

/** Admins view a member's profile, read-only (US6-5, FR-031). */
export function MemberDetailPage() {
  const { gymId, personId } = useParams() as { gymId: string; personId: string };
  const { me } = useAuth();
  const gym = me?.gyms.find((g) => g.gymId === gymId);
  const [member, setMember] = useState<Schemas['Member'] | null>();

  useEffect(() => {
    void api
      .GET('/v1/gyms/{gymId}/members/{personId}', { params: { path: { gymId, personId } } })
      .then(({ data }) => setMember(data ?? null));
  }, [gymId, personId]);

  if (member === undefined) return null;
  return (
    <Page
      title={member ? `${member.firstName} ${member.lastName}` : 'Member'}
      header={<AppHeader title={gym?.name} />}
    >
      <Link to={`/g/${gymId}/members`}>Back to members</Link>
      {member ? (
        <dl>
          <dt>Email</dt>
          <dd>{member.email}</dd>
          <dt>Role</dt>
          <dd>{member.role === 'admin' ? 'Admin' : 'Participant'}</dd>
          <dt>Joined</dt>
          <dd>{new Date(member.joinedAt).toLocaleDateString()}</dd>
        </dl>
      ) : (
        <Notice>This person is not a member of this gym.</Notice>
      )}
      <Muted>Only the member can change their profile.</Muted>
    </Page>
  );
}
