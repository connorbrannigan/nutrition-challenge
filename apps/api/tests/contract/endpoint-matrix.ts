// Constitution Principle II: every endpoint has integration tests for success, validation
// failure, authorization failure and cross-tenant (or cross-account) access.
//
// One entry per contract operation. List the test files (relative to apps/api/tests) that cover
// each kind of test, or 'n/a: <reason>'. 'pending' is allowed only while the operation is not
// implemented yet; endpoint-matrix.test.ts enforces both rules.

export type Coverage = readonly string[] | `n/a: ${string}`;

export interface EndpointCoverage {
  success: Coverage;
  validation: Coverage;
  authorization: Coverage;
  crossTenant: Coverage;
}

export const endpointMatrix: Record<string, EndpointCoverage | 'pending'> = {
  signIn: {
    success: ['integration/auth/sign-in.test.ts'],
    validation: ['integration/http/boundary.test.ts', 'contract/auth.test.ts'],
    authorization: ['integration/auth/sign-in.test.ts', 'integration/auth/lockout.test.ts'],
    crossTenant: 'n/a: not gym-scoped; returns only the signed-in person’s own data',
  },
  signOut: {
    success: ['integration/auth/sign-out.test.ts'],
    validation: 'n/a: no request body or parameters',
    authorization: ['integration/auth/sign-out.test.ts'],
    crossTenant: 'n/a: ends only the session that made the request',
  },
  requestPasswordReset: {
    success: ['integration/auth/password-reset.test.ts'],
    validation: ['integration/auth/password-reset.test.ts'],
    authorization: ['integration/auth/password-reset.test.ts'],
    crossTenant: 'n/a: public; the response is the same for every email',
  },
  resetPassword: {
    success: ['integration/auth/password-reset.test.ts'],
    validation: ['integration/auth/password-reset.test.ts'],
    authorization: 'n/a: public; the unguessable token is the credential',
    crossTenant: 'n/a: changes only the account the token was issued for',
  },
  confirmEmail: {
    success: ['integration/join/sign-up.test.ts'],
    validation: ['integration/join/sign-up.test.ts', 'contract/gym-admin.test.ts'],
    authorization: 'n/a: public; the unguessable token is the credential',
    crossTenant: 'n/a: confirms only the account the token was issued for',
  },
  getMe: {
    success: ['integration/me/get-me.test.ts'],
    validation: 'n/a: no request body or parameters',
    authorization: ['integration/me/get-me.test.ts', 'integration/http/session.test.ts'],
    crossTenant: ['integration/me/get-me.test.ts'],
  },
  setCurrentGym: {
    success: ['integration/me/current-gym.test.ts'],
    validation: ['integration/me/current-gym.test.ts'],
    authorization: ['integration/me/current-gym.test.ts'],
    crossTenant: ['integration/me/current-gym.test.ts'],
  },
  updateProfile: {
    success: ['integration/me/profile.test.ts'],
    validation: ['integration/me/profile.test.ts'],
    authorization: ['integration/me/profile.test.ts'],
    crossTenant: ['integration/me/profile.test.ts'],
  },
  requestEmailChange: {
    success: ['integration/me/email-change.test.ts'],
    validation: ['integration/me/email-change.test.ts'],
    authorization: ['integration/me/email-change.test.ts'],
    crossTenant: 'n/a: changes only the signed-in person’s own email',
  },
  changePassword: {
    success: ['integration/me/password-change.test.ts'],
    validation: ['integration/me/password-change.test.ts'],
    authorization: ['integration/me/password-change.test.ts'],
    crossTenant: 'n/a: changes only the signed-in person’s own password',
  },
  deleteAccount: {
    success: ['integration/me/delete-account.test.ts'],
    validation: ['integration/me/delete-account.test.ts'],
    authorization: ['integration/me/delete-account.test.ts'],
    crossTenant: 'n/a: deletes only the signed-in person’s own account',
  },
  leaveGym: {
    success: ['integration/me/invitations-and-leave.test.ts'],
    validation: ['integration/me/invitations-and-leave.test.ts'],
    authorization: ['integration/me/invitations-and-leave.test.ts', 'contract/gym-admin.test.ts'],
    crossTenant: ['integration/me/invitations-and-leave.test.ts'],
  },
  acceptInvitationInApp: {
    success: ['integration/me/invitations-and-leave.test.ts'],
    validation: ['integration/me/invitations-and-leave.test.ts'],
    authorization: ['integration/me/invitations-and-leave.test.ts'],
    crossTenant: ['integration/me/invitations-and-leave.test.ts'],
  },
  declineInvitationInApp: {
    success: ['integration/me/invitations-and-leave.test.ts'],
    validation: ['integration/me/invitations-and-leave.test.ts'],
    authorization: ['integration/me/invitations-and-leave.test.ts'],
    crossTenant: ['integration/me/invitations-and-leave.test.ts'],
  },
  getInvitation: {
    success: ['integration/invitations/accept-link.test.ts'],
    validation: ['integration/invitations/accept-link.test.ts'],
    authorization: 'n/a: public; the unguessable token is the credential',
    crossTenant: ['integration/invitations/accept-link.test.ts'],
  },
  acceptInvitation: {
    success: ['integration/invitations/accept-link.test.ts'],
    validation: ['integration/invitations/accept-link.test.ts'],
    authorization: ['integration/invitations/accept-link.test.ts'],
    crossTenant: ['integration/invitations/accept-link.test.ts'],
  },
  declineInvitation: {
    success: ['integration/invitations/accept-link.test.ts'],
    validation: ['integration/invitations/accept-link.test.ts'],
    authorization: 'n/a: public; the unguessable token is the credential',
    crossTenant: ['integration/invitations/accept-link.test.ts'],
  },
  getJoinLink: {
    success: ['integration/join/join-link.test.ts'],
    validation: ['integration/join/join-link.test.ts'],
    authorization: 'n/a: public; the unguessable token is the credential',
    crossTenant: ['integration/join/join-link.test.ts'],
  },
  signUpWithJoinLink: {
    success: ['integration/join/sign-up.test.ts'],
    validation: ['integration/join/sign-up.test.ts'],
    authorization: ['integration/join/sign-up.test.ts'],
    crossTenant: 'n/a: public; creates a request only for the link’s gym',
  },
  requestToJoin: {
    success: ['integration/join/requests.test.ts'],
    validation: ['integration/join/requests.test.ts'],
    authorization: ['integration/join/requests.test.ts', 'contract/gym-admin.test.ts'],
    crossTenant: ['integration/join/requests.test.ts'],
  },
  listMembers: {
    success: ['integration/gym-admin/members.test.ts'],
    validation: ['integration/gym-admin/members.test.ts'],
    authorization: ['integration/gym-admin/members.test.ts'],
    crossTenant: ['integration/gym-admin/members.test.ts', 'isolation/gym-admin.test.ts'],
  },
  getMember: {
    success: [
      'integration/gym-admin/members.test.ts',
      'integration/gym-admin/member-profile.test.ts',
    ],
    validation: ['integration/gym-admin/members.test.ts'],
    authorization: ['integration/gym-admin/members.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  changeMemberRole: {
    success: ['integration/gym-admin/members.test.ts'],
    validation: ['integration/gym-admin/members.test.ts'],
    authorization: ['integration/gym-admin/members.test.ts', 'contract/gym-admin.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  removeMember: {
    success: ['integration/gym-admin/members.test.ts'],
    validation: ['integration/gym-admin/members.test.ts'],
    authorization: ['integration/gym-admin/members.test.ts', 'contract/gym-admin.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  listInvitations: {
    success: ['integration/gym-admin/invitations.test.ts'],
    validation: 'n/a: path parameter only, validated as for every gym route',
    authorization: ['integration/gym-admin/invitations.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  createInvitation: {
    success: ['integration/gym-admin/invitations.test.ts'],
    validation: ['integration/gym-admin/invitations.test.ts'],
    authorization: ['integration/gym-admin/invitations.test.ts', 'contract/gym-admin.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  resendInvitation: {
    success: ['integration/gym-admin/invitations.test.ts'],
    validation: ['integration/gym-admin/invitations.test.ts'],
    authorization: ['integration/gym-admin/invitations.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  revokeInvitation: {
    success: ['integration/gym-admin/invitations.test.ts'],
    validation: ['integration/gym-admin/invitations.test.ts'],
    authorization: ['integration/gym-admin/invitations.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  getGymJoinLink: {
    success: ['integration/join/join-link.test.ts'],
    validation: 'n/a: path parameter only, validated as for every gym route',
    authorization: ['integration/join/join-link.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  createGymJoinLink: {
    success: ['integration/join/join-link.test.ts'],
    validation: 'n/a: no request body; path parameter validated as for every gym route',
    authorization: ['integration/join/join-link.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  disableGymJoinLink: {
    success: ['integration/join/join-link.test.ts'],
    validation: 'n/a: no request body; path parameter validated as for every gym route',
    authorization: ['integration/join/join-link.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  listJoinRequests: {
    success: ['integration/join/requests.test.ts'],
    validation: 'n/a: path parameter only, validated as for every gym route',
    authorization: ['integration/join/requests.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  approveJoinRequest: {
    success: ['integration/join/requests.test.ts'],
    validation: ['integration/join/requests.test.ts'],
    authorization: ['integration/join/requests.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  rejectJoinRequest: {
    success: ['integration/join/requests.test.ts'],
    validation: ['integration/join/requests.test.ts'],
    authorization: ['integration/join/requests.test.ts'],
    crossTenant: ['isolation/gym-admin.test.ts'],
  },
  listGyms: {
    success: ['integration/platform/gyms.test.ts'],
    validation: 'n/a: no request body or parameters',
    authorization: ['integration/platform/access.test.ts'],
    crossTenant:
      'n/a: platform-wide operation for orchestrators; never returns participant data (checked in gyms.test.ts)',
  },
  createGym: {
    success: ['integration/platform/gyms.test.ts'],
    validation: ['integration/platform/gyms.test.ts'],
    authorization: ['integration/platform/access.test.ts'],
    crossTenant:
      'n/a: platform-wide operation for orchestrators; never returns participant data (checked in gyms.test.ts)',
  },
  updateGym: {
    success: ['integration/platform/gyms.test.ts'],
    validation: ['integration/platform/gyms.test.ts'],
    authorization: ['integration/platform/access.test.ts'],
    crossTenant:
      'n/a: platform-wide operation for orchestrators; never returns participant data (checked in gyms.test.ts)',
  },
  inviteGymAdmin: {
    success: ['integration/platform/gyms.test.ts'],
    validation: ['integration/platform/gyms.test.ts'],
    authorization: ['integration/platform/access.test.ts'],
    crossTenant:
      'n/a: platform-wide operation for orchestrators; never returns participant data (checked in gyms.test.ts)',
  },
  listOrchestrators: {
    success: ['integration/platform/orchestrators.test.ts'],
    validation: 'n/a: no request body or parameters',
    authorization: ['integration/platform/access.test.ts'],
    crossTenant: 'n/a: platform-wide; returns orchestrator emails only',
  },
  addOrchestrator: {
    success: ['integration/platform/orchestrators.test.ts'],
    validation: ['integration/platform/orchestrators.test.ts'],
    authorization: ['integration/platform/access.test.ts'],
    crossTenant: 'n/a: platform-wide; returns orchestrator emails only',
  },
  removeOrchestrator: {
    success: ['integration/platform/orchestrators.test.ts'],
    validation: ['integration/platform/orchestrators.test.ts'],
    authorization: ['integration/platform/access.test.ts'],
    crossTenant: 'n/a: platform-wide; returns orchestrator emails only',
  },
};
