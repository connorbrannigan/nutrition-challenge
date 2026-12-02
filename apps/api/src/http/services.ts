import { listOwnActiveGyms } from '../db/repositories/memberships';
import { getOwnPerson } from '../db/repositories/people';
import { createSession } from '../db/repositories/sessions';
import { withPersonScope } from '../db/scope';
import { MeService } from '../domain/accounts/me';
import { SignInService } from '../domain/accounts/sign-in';
import { GymService } from '../domain/gyms/gyms';
import { OrchestratorService } from '../domain/gyms/orchestrators';
import { InvitationAcceptanceService } from '../domain/invitations/accept';
import { attemptsSince, recordAttempt } from '../platform/auth-attempts';
import { platformGymPorts } from '../platform/gyms';
import { platformInvitationPorts } from '../platform/invitations';
import { platformOrchestratorPorts } from '../platform/orchestrators';
import { findPersonForSignIn } from '../platform/people';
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
        };
      }),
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
    hashPassword,
    createSession: startSession,
    now: deps.now,
  });

  return { signIn, me, gyms, orchestrators, invitations };
}

export type Services = ReturnType<typeof createServices>;
