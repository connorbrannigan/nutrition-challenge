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
  requestPasswordReset: 'pending',
  resetPassword: 'pending',
  confirmEmail: 'pending',
  getMe: {
    success: ['integration/me/get-me.test.ts'],
    validation: 'n/a: no request body or parameters',
    authorization: ['integration/me/get-me.test.ts', 'integration/http/session.test.ts'],
    crossTenant: ['integration/me/get-me.test.ts'],
  },
  setCurrentGym: 'pending',
  updateProfile: 'pending',
  requestEmailChange: 'pending',
  changePassword: 'pending',
  deleteAccount: 'pending',
  leaveGym: 'pending',
  acceptInvitationInApp: 'pending',
  declineInvitationInApp: 'pending',
  getInvitation: 'pending',
  acceptInvitation: 'pending',
  declineInvitation: 'pending',
  getJoinLink: 'pending',
  signUpWithJoinLink: 'pending',
  requestToJoin: 'pending',
  listMembers: 'pending',
  getMember: 'pending',
  changeMemberRole: 'pending',
  removeMember: 'pending',
  listInvitations: 'pending',
  createInvitation: 'pending',
  resendInvitation: 'pending',
  revokeInvitation: 'pending',
  getGymJoinLink: 'pending',
  createGymJoinLink: 'pending',
  disableGymJoinLink: 'pending',
  listJoinRequests: 'pending',
  approveJoinRequest: 'pending',
  rejectJoinRequest: 'pending',
  listGyms: 'pending',
  createGym: 'pending',
  updateGym: 'pending',
  inviteGymAdmin: 'pending',
  listOrchestrators: 'pending',
  addOrchestrator: 'pending',
  removeOrchestrator: 'pending',
};
