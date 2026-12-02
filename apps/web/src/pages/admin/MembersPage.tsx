import type { Schemas } from '@nc/contracts';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';

import { api } from '../../api/client';
import { type FormErrors, formErrorsFrom, noErrors } from '../../api/errors';
import { useAuth } from '../../auth/AuthProvider';
import {
  Button,
  Card,
  FormError,
  Link,
  List,
  ListItem,
  Notice,
  Page,
  Row,
  SelectField,
  Stack,
  TextField,
} from '../../components';
import { AppHeader } from '../../components/AppHeader';
import { JoinLinkPanel } from './JoinLinkPanel';

type Member = Schemas['Member'];
type Invitation = Schemas['Invitation'];
type Role = Schemas['GymRole'];

const roleOptions = [
  { value: 'participant', label: 'Participant' },
  { value: 'admin', label: 'Admin' },
];
const STATUS: Record<Invitation['status'], string> = {
  pending: 'Pending',
  expired: 'Expired',
  accepted: 'Accepted',
  declined: 'Declined',
  revoked: 'Revoked',
};

/** Admins: members, invitations and the join link (US3-1 to US3-6, US3-11). */
export function MembersPage() {
  const gymId = useParams().gymId as string;
  const { me } = useAuth();
  const gym = me?.gyms.find((g) => g.gymId === gymId);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [errors, setErrors] = useState<FormErrors>(noErrors);
  const [notice, setNotice] = useState<string>();

  const loadInvitations = useCallback(async () => {
    const { data } = await api.GET('/v1/gyms/{gymId}/invitations', {
      params: { path: { gymId } },
    });
    setInvitations(data ?? []);
  }, [gymId]);

  useEffect(() => {
    void api
      .GET('/v1/gyms/{gymId}/members', { params: { path: { gymId } } })
      .then(({ data }) => setMembers(data ?? []));
    void loadInvitations();
  }, [gymId, loadInvitations]);

  /** Runs an action; shows its error, or the success message. */
  async function run(
    action: Promise<{ error?: Schemas['Error']; response: Response }>,
    done?: string,
  ) {
    const { error, response } = await action;
    if (!response.ok) {
      setErrors(formErrorsFrom(error));
      return false;
    }
    setErrors(noErrors);
    setNotice(done);
    return true;
  }

  async function changeRole(member: Member, role: Role) {
    const params = { path: { gymId, personId: member.personId } };
    if (await run(api.PATCH('/v1/gyms/{gymId}/members/{personId}', { params, body: { role } }))) {
      setMembers((all) => all.map((m) => (m.personId === member.personId ? { ...m, role } : m)));
    }
  }

  async function remove(member: Member) {
    const params = { path: { gymId, personId: member.personId } };
    const done = `${member.firstName} ${member.lastName} was removed.`;
    if (await run(api.DELETE('/v1/gyms/{gymId}/members/{personId}', { params }), done)) {
      setMembers((all) => all.filter((m) => m.personId !== member.personId));
    }
  }

  async function invitationAction(invitation: Invitation, action: 'resend' | 'revoke') {
    const params = { path: { gymId, invitationId: invitation.id } };
    const ok =
      action === 'resend'
        ? await run(
            api.POST('/v1/gyms/{gymId}/invitations/{invitationId}/resend', { params }),
            `The invitation was sent again to ${invitation.email}.`,
          )
        : await run(api.DELETE('/v1/gyms/{gymId}/invitations/{invitationId}', { params }));
    if (ok) await loadInvitations();
  }

  return (
    <Page title="Members" header={<AppHeader title={gym?.name} />}>
      <Row>
        <Link to={`/g/${gymId}`}>Back to gym</Link>
        <Link to={`/g/${gymId}/join-requests`}>Join requests</Link>
      </Row>
      {notice && <Notice>{notice}</Notice>}
      <FormError>{errors.form}</FormError>
      <List>
        {members.map((m) => (
          <ListItem key={m.personId}>
            <span>
              <Link to={`/g/${gymId}/members/${m.personId}`}>
                {m.firstName} {m.lastName}
              </Link>{' '}
              · {m.email} · {m.role === 'admin' ? 'Admin' : 'Participant'}
            </span>
            {m.personId !== me?.personId && (
              <Row>
                <Button
                  variant="secondary"
                  onClick={() => void changeRole(m, m.role === 'admin' ? 'participant' : 'admin')}
                >
                  {m.role === 'admin' ? 'Make participant' : 'Make admin'}
                </Button>
                <Button variant="secondary" onClick={() => void remove(m)}>
                  Remove
                </Button>
              </Row>
            )}
          </ListItem>
        ))}
      </List>

      <InviteForm
        gymId={gymId}
        onInvited={(email) => {
          setNotice(`An invitation was sent to ${email}.`);
          void loadInvitations();
        }}
      />

      {invitations.length > 0 && (
        <Card title="Invitations">
          <List>
            {invitations.map((i) => (
              <ListItem key={i.id}>
                <span>
                  {i.email} · {i.role === 'admin' ? 'Admin' : 'Participant'} · {STATUS[i.status]}
                </span>
                {(i.status === 'pending' || i.status === 'expired') && (
                  <Row>
                    <Button variant="secondary" onClick={() => void invitationAction(i, 'resend')}>
                      Resend
                    </Button>
                    {i.status === 'pending' && (
                      <Button
                        variant="secondary"
                        onClick={() => void invitationAction(i, 'revoke')}
                      >
                        Revoke
                      </Button>
                    )}
                  </Row>
                )}
              </ListItem>
            ))}
          </List>
        </Card>
      )}

      <JoinLinkPanel gymId={gymId} />
    </Page>
  );
}

function InviteForm({ gymId, onInvited }: { gymId: string; onInvited(email: string): void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('participant');
  const [errors, setErrors] = useState<FormErrors>(noErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { data, error } = await api.POST('/v1/gyms/{gymId}/invitations', {
      params: { path: { gymId } },
      body: { email, role },
    });
    if (!data) return setErrors(formErrorsFrom(error));
    setErrors(noErrors);
    setEmail('');
    onInvited(data.email);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Stack>
        <h2>Invite someone</h2>
        <TextField
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.fields.email}
        />
        <SelectField
          label="Role"
          options={roleOptions}
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
        />
        <FormError>{errors.form}</FormError>
        <Button type="submit">Send invitation</Button>
      </Stack>
    </form>
  );
}
