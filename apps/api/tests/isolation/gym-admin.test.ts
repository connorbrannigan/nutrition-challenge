import { createTestApp, type TestApp } from '../support/app';
import { createTestDatabase, type TestDatabase } from '../support/db';
import { type Factories, factories } from '../support/factories';
import { expectIsolated, type GymScopedOperation } from './harness';

// FR-002, SC-005: every /v1/gyms/{gymId}/* operation, called by an admin of another gym.

let t: TestDatabase;
let f: Factories;
let api: TestApp;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
  api = await createTestApp(t);
});
afterAll(async () => {
  await api.close();
  await t.destroy();
});

const withMember = async (gymId: string) => ({ personId: (await f.member(gymId)).id });
const withInvitation = async (gymId: string) => ({ invitationId: (await f.invitation(gymId)).id });
const withRequest = async (gymId: string) => ({
  requestId: (await f.joinRequest(gymId, (await f.person()).id)).id,
});
const withLink = async (gymId: string) => {
  await f.joinLink(gymId);
  return {};
};

const operations: Record<string, GymScopedOperation> = {
  listMembers: { method: 'GET', url: ({ gymId }) => `/api/v1/gyms/${gymId}/members` },
  getMember: {
    method: 'GET',
    setup: withMember,
    url: ({ gymId, personId }) => `/api/v1/gyms/${gymId}/members/${personId}`,
  },
  changeMemberRole: {
    method: 'PATCH',
    setup: withMember,
    payload: { role: 'admin' },
    url: ({ gymId, personId }) => `/api/v1/gyms/${gymId}/members/${personId}`,
  },
  removeMember: {
    method: 'DELETE',
    setup: withMember,
    url: ({ gymId, personId }) => `/api/v1/gyms/${gymId}/members/${personId}`,
  },
  listInvitations: { method: 'GET', url: ({ gymId }) => `/api/v1/gyms/${gymId}/invitations` },
  createInvitation: {
    method: 'POST',
    payload: { email: 'x@y.test', role: 'admin' },
    url: ({ gymId }) => `/api/v1/gyms/${gymId}/invitations`,
  },
  resendInvitation: {
    method: 'POST',
    setup: withInvitation,
    url: ({ gymId, invitationId }) => `/api/v1/gyms/${gymId}/invitations/${invitationId}/resend`,
  },
  revokeInvitation: {
    method: 'DELETE',
    setup: withInvitation,
    url: ({ gymId, invitationId }) => `/api/v1/gyms/${gymId}/invitations/${invitationId}`,
  },
  getGymJoinLink: {
    method: 'GET',
    setup: withLink,
    url: ({ gymId }) => `/api/v1/gyms/${gymId}/join-link`,
  },
  createGymJoinLink: { method: 'POST', url: ({ gymId }) => `/api/v1/gyms/${gymId}/join-link` },
  disableGymJoinLink: {
    method: 'DELETE',
    setup: withLink,
    url: ({ gymId }) => `/api/v1/gyms/${gymId}/join-link`,
  },
  listJoinRequests: {
    method: 'GET',
    setup: withRequest,
    url: ({ gymId }) => `/api/v1/gyms/${gymId}/join-requests`,
  },
  approveJoinRequest: {
    method: 'POST',
    setup: withRequest,
    url: ({ gymId, requestId }) => `/api/v1/gyms/${gymId}/join-requests/${requestId}/approve`,
  },
  rejectJoinRequest: {
    method: 'POST',
    setup: withRequest,
    url: ({ gymId, requestId }) => `/api/v1/gyms/${gymId}/join-requests/${requestId}/reject`,
  },
};

it.each(Object.entries(operations))('%s is isolated between gyms', async (_name, op) => {
  await expectIsolated(api, f, op);
});

it('another gym’s data is unchanged afterwards', async () => {
  const gym = await f.gym();
  const pat = await f.member(gym.id);
  await expectIsolated(api, f, {
    method: 'DELETE',
    url: () => `/api/v1/gyms/${gym.id}/members/${pat.id}`,
  });
  const rows = await t.platform.selectFrom('memberships').where('person_id', '=', pat.id).execute();
  expect(rows).toHaveLength(1);
});
