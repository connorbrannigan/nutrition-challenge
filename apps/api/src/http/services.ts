import { issueEmailToken } from '../db/repositories/email-tokens';
import {
  findPendingInvitation,
  getInvitation,
  insertInvitation,
  listInvitations,
  renewInvitation,
  revokeInvitation,
} from '../db/repositories/invitations';
import { activeJoinLink, disableJoinLink, insertJoinLink } from '../db/repositories/join-links';
import {
  decideJoinRequest,
  getPendingJoinRequest,
  insertOwnJoinRequest,
  listPendingJoinRequests,
} from '../db/repositories/join-requests';
import {
  addParticipant,
  clearOwnLastGym,
  deleteMembership,
  getMember,
  gymName,
  isMemberEmail,
  listMembers,
  listOwnActiveGyms,
  lockAdminIds,
  setMemberRole,
} from '../db/repositories/memberships';
import {
  getOwnPerson,
  setOwnLastGym,
  setOwnPasswordHash,
  updateOwnNames,
} from '../db/repositories/people';
import { createSession, deleteOtherSessions } from '../db/repositories/sessions';
import { type Scoped, withGymScope, withPersonScope } from '../db/scope';
import { AccountDeletionService } from '../domain/accounts/deletion';
import { EmailConfirmationService } from '../domain/accounts/email-confirmation';
import { MeService } from '../domain/accounts/me';
import { PasswordResetService } from '../domain/accounts/password-reset';
import { ProfileService } from '../domain/accounts/profile';
import { SignInService } from '../domain/accounts/sign-in';
import type { InGym } from '../domain/gym-scope';
import { GymService } from '../domain/gyms/gyms';
import { OrchestratorService } from '../domain/gyms/orchestrators';
import { InvitationAcceptanceService } from '../domain/invitations/accept';
import { InvitationAdminService } from '../domain/invitations/admin';
import { JoinLinkService } from '../domain/join/join-links';
import { JoinRequestService } from '../domain/join/join-requests';
import { MembershipService } from '../domain/memberships/memberships';
import type { EmailMessage } from '../email/sender';
import { attemptsSince, recordAttempt } from '../platform/auth-attempts';
import { platformGymPorts } from '../platform/gyms';
import { platformInvitationPorts } from '../platform/invitations';
import { findActiveJoinLink } from '../platform/join-links';
import { findPendingInvitationById, joinRequestsOf, pendingInvitationsFor } from '../platform/me';
import { platformOrchestratorPorts } from '../platform/orchestrators';
import {
  completePasswordReset,
  confirmEmailToken,
  createJoinLinkSignUp,
  deletePerson,
  findPersonForSignIn,
  passwordHashOf,
  personIdByEmail,
} from '../platform/people';
import { hashPassword, verifyPassword } from '../security/passwords';
import { generateToken } from '../security/tokens';
import type { AppDeps } from './deps';

// Wires domain services to their data access. Domain code never imports the database.

export function createServices(deps: AppDeps) {
  let dummyHash: Promise<string> | undefined;

  const signIn = new SignInService({
    findPerson: async (email) => {
      const row = await findPersonForSignIn(deps.platform, email);
      return (
        row && { id: row.id, passwordHash: row.password_hash, confirmed: !!row.email_confirmed_at }
      );
    },
    recentFailures: (email, since) => attemptsSince(deps.platform, 'sign_in_failure', email, since),
    recordFailure: async (email, at) => {
      await recordAttempt(deps.platform, 'sign_in_failure', email, at);
    },
    verifyPassword,
    dummyHash: () => (dummyHash ??= hashPassword(generateToken().token)),
    createSession: (personId, tokenHash, now) =>
      withPersonScope(deps.db, personId, async (trx) => {
        const { id } = await createSession(trx, personId, tokenHash, now);
        return id;
      }),
    now: deps.now,
  });

  const me = new MeService({
    load: (personId) =>
      withPersonScope(deps.db, personId, async (trx) => {
        const person = await getOwnPerson(trx, personId);
        return {
          profile: {
            firstName: person.first_name,
            lastName: person.last_name,
            email: person.email,
          },
          isOrchestrator: person.is_orchestrator,
          gyms: await listOwnActiveGyms(trx, personId),
          lastGymId: person.last_gym_id,
          invitations: await pendingInvitationsFor(deps.platform, person.email),
          joinRequests: await joinRequestsOf(deps.platform, personId),
        };
      }),
    saveLastGym: async (personId, gymId) => {
      await withGymScope(deps.db, { gymId, personId }, (trx) =>
        setOwnLastGym(trx, personId, gymId),
      );
    },
    now: deps.now,
  });

  const startSession = (personId: string, tokenHash: Buffer, now: Date) =>
    withPersonScope(deps.db, personId, (trx) => createSession(trx, personId, tokenHash, now));

  const gyms = new GymService({
    ...platformGymPorts(deps.platform),
    sendEmail: (message) => deps.email.send(message),
    appBaseUrl: deps.config.appBaseUrl,
    now: deps.now,
  });

  const orchestrators = new OrchestratorService(platformOrchestratorPorts(deps.platform));

  const invitations = new InvitationAcceptanceService({
    ...platformInvitationPorts(deps.platform),
    findPendingInvitationById: (id, now) => findPendingInvitationById(deps.platform, id, now),
    hashPassword,
    createSession: startSession,
    now: deps.now,
  });

  // ---------------------------------------------------------------- one gym (US3)

  /** Binds a repository to a gym-scoped transaction (row-level security applies). */
  const inGym =
    <Repo>(repo: (trx: Scoped, gymId: string) => Repo): InGym<Repo> =>
    (caller, fn) =>
      withGymScope(deps.db, caller, (trx, role) => fn(repo(trx, caller.gymId), role));
  const sendEmail = (message: EmailMessage) => deps.email.send(message);
  const appBaseUrl = deps.config.appBaseUrl;

  const memberships = new MembershipService({
    inGym: inGym((trx, gymId) => ({
      list: () => listMembers(trx, gymId),
      get: (personId) => getMember(trx, gymId, personId),
      lockAdminIds: () => lockAdminIds(trx, gymId),
      setRole: async (personId, role) => {
        await setMemberRole(trx, gymId, personId, role, deps.now());
      },
      remove: async (personId) => {
        await deleteMembership(trx, gymId, personId);
      },
      clearOwnLastGym: async (personId) => {
        await clearOwnLastGym(trx, personId, gymId);
      },
    })),
  });

  const gymInvitations = new InvitationAdminService({
    inGym: inGym((trx, gymId) => ({
      gymName: () => gymName(trx, gymId),
      list: () => listInvitations(trx, gymId),
      get: (id) => getInvitation(trx, gymId, id),
      isMember: (email) => isMemberEmail(trx, gymId, email),
      findPending: (email) => findPendingInvitation(trx, gymId, email),
      insert: (input) => insertInvitation(trx, { ...input, gymId, now: deps.now() }),
      renew: (id, tokenHash) => renewInvitation(trx, gymId, id, tokenHash, deps.now()),
      revoke: (id) => revokeInvitation(trx, gymId, id, deps.now()),
    })),
    sendEmail,
    appBaseUrl,
    now: deps.now,
  });

  const findLink = (tokenHash: Buffer) => findActiveJoinLink(deps.platform, tokenHash);

  const joinLinks = new JoinLinkService({
    inGym: inGym((trx, gymId) => ({
      active: () => activeJoinLink(trx, gymId),
      disable: async () => {
        await disableJoinLink(trx, gymId, deps.now());
      },
      insert: (tokenHash, createdBy) =>
        insertJoinLink(trx, { gymId, tokenHash, createdBy, now: deps.now() }),
    })),
    findActiveLink: findLink,
    appBaseUrl,
  });

  const joinRequests = new JoinRequestService({
    inGym: inGym((trx, gymId) => ({
      gymName: () => gymName(trx, gymId),
      listPending: () => listPendingJoinRequests(trx, gymId),
      getPending: (id) => getPendingJoinRequest(trx, gymId, id),
      decide: (id, status, decidedBy) =>
        decideJoinRequest(trx, { gymId, id, status, decidedBy, now: deps.now() }),
      addParticipant: async (personId) => {
        await addParticipant(trx, gymId, personId);
      },
    })),
    findActiveLink: findLink,
    personIdByEmail: (email) => personIdByEmail(deps.platform, email),
    createSignUp: (input, beforeCommit) => createJoinLinkSignUp(deps.platform, input, beforeCommit),
    requestAsPerson: (personId, gymId, now) =>
      withPersonScope(deps.db, personId, (trx) => insertOwnJoinRequest(trx, personId, gymId, now)),
    hashPassword,
    sendEmail,
    appBaseUrl,
    now: deps.now,
  });

  const emailConfirmation = new EmailConfirmationService({
    confirm: (tokenHash, now) => confirmEmailToken(deps.platform, tokenHash, now),
    now: deps.now,
  });

  const profile = new ProfileService({
    updateNames: (personId, names) =>
      withPersonScope(deps.db, personId, (trx) => updateOwnNames(trx, personId, names, deps.now())),
    passwordHashOf: (personId) => passwordHashOf(deps.platform, personId),
    verifyPassword,
    hashPassword,
    issueEmailChange: async (personId, newEmail, tokenHash) => {
      await withPersonScope(deps.db, personId, (trx) =>
        issueEmailToken(trx, {
          personId,
          purpose: 'email_change',
          tokenHash,
          newEmail,
          now: deps.now(),
        }),
      );
    },
    setPassword: async (personId, keepSessionId, hash) => {
      await withPersonScope(deps.db, personId, async (trx) => {
        await setOwnPasswordHash(trx, personId, hash, deps.now());
        await deleteOtherSessions(trx, personId, keepSessionId);
      });
    },
    sendEmail,
    appBaseUrl,
    now: deps.now,
  });

  const passwordReset = new PasswordResetService({
    recentRequests: (email, since) => attemptsSince(deps.platform, 'reset_request', email, since),
    recordRequest: async (email, at) => {
      await recordAttempt(deps.platform, 'reset_request', email, at);
    },
    personIdByEmail: (email) => personIdByEmail(deps.platform, email),
    issueToken: async (personId, tokenHash, now) => {
      await withPersonScope(deps.db, personId, (trx) =>
        issueEmailToken(trx, { personId, purpose: 'password_reset', tokenHash, now }),
      );
    },
    completeReset: (tokenHash, passwordHash, now) =>
      completePasswordReset(deps.platform, tokenHash, passwordHash, now),
    hashPassword,
    sendEmail,
    appBaseUrl,
    now: deps.now,
  });

  const accountDeletion = new AccountDeletionService({
    passwordHashOf: (personId) => passwordHashOf(deps.platform, personId),
    verifyPassword,
    deleteAccount: (personId, now) => deletePerson(deps.platform, personId, now),
    now: deps.now,
  });

  return {
    signIn,
    accountDeletion,
    passwordReset,
    me,
    gyms,
    orchestrators,
    invitations,
    memberships,
    gymInvitations,
    joinLinks,
    joinRequests,
    emailConfirmation,
    profile,
  };
}

export type Services = ReturnType<typeof createServices>;
