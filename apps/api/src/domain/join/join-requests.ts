import type { Schemas } from '@nc/contracts';

import { EMAIL_TOKEN_LIFETIME } from '../../db/repositories/email-tokens';
import type { EmailMessage } from '../../email/sender';
import {
  alreadyRegisteredEmail,
  joinApprovedEmail,
  signUpConfirmationEmail,
} from '../../email/templates';
import { checkPasswordPolicy, PASSWORD_POLICY_MESSAGES } from '../../security/passwords';
import { generateToken, hashToken } from '../../security/tokens';
import { ConflictError, EmailFailedError, NotFoundError, ValidationError } from '../errors';
import type { GymCaller, InGym } from '../gym-scope';

export type JoinRequest = Omit<Schemas['JoinRequest'], 'createdAt'> & { createdAt: Date };

export interface JoinRequestRepo {
  gymName(): Promise<string>;
  listPending(): Promise<JoinRequest[]>;
  getPending(id: string): Promise<JoinRequest | undefined>;
  decide(id: string, status: 'approved' | 'rejected', decidedBy: string): Promise<boolean>;
  addParticipant(personId: string): Promise<void>;
}

export interface SignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface JoinRequestPorts {
  inGym: InGym<JoinRequestRepo>;
  findActiveLink(tokenHash: Buffer): Promise<{ gymId: string; gymName: string } | undefined>;
  personIdByEmail(email: string): Promise<string | undefined>;
  /** beforeCommit sends the confirmation email; throwing saves nothing. */
  createSignUp(
    input: Omit<SignUpInput, 'password'> & {
      gymId: string;
      passwordHash: string;
      tokenHash: Buffer;
      tokenExpiresAt: Date;
      now: Date;
    },
    beforeCommit: () => Promise<void>,
  ): Promise<'ok' | 'exists'>;
  /** In the person's own scope. */
  requestAsPerson(
    personId: string,
    gymId: string,
    now: Date,
  ): Promise<{ id: string; createdAt: Date } | 'member' | 'pending'>;
  hashPassword(password: string): Promise<string>;
  sendEmail(message: EmailMessage): Promise<void>;
  appBaseUrl: string;
  now(): Date;
}

/** Joining through a gym's link with admin approval (FR-035, FR-037 to FR-041). */
export class JoinRequestService {
  constructor(private readonly ports: JoinRequestPorts) {}

  /**
   * New person: unconfirmed account + pending request + confirmation email. Existing email: no
   * account, a "sign in to join" email instead. The caller cannot tell which happened, so the
   * response does not reveal registered emails. Returns 'email_failed' (for logging only) if
   * the email could not be sent; nothing is saved then, so the person can try again.
   */
  async signUp(token: string, input: SignUpInput): Promise<'sent' | 'email_failed'> {
    const policy = checkPasswordPolicy(input.password);
    if (policy) throw new ValidationError({ password: PASSWORD_POLICY_MESSAGES[policy] });
    const link = await this.findLink(token);
    const { appBaseUrl, sendEmail } = this.ports;

    if (await this.ports.personIdByEmail(input.email)) {
      const message = alreadyRegisteredEmail(link.gymName, `${appBaseUrl}/join/${token}`);
      return sendEmail({ to: input.email, ...message }).then(
        () => 'sent' as const,
        () => 'email_failed' as const,
      );
    }

    const now = this.ports.now();
    const confirm = generateToken();
    try {
      await this.ports.createSignUp(
        {
          gymId: link.gymId,
          email: input.email,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          passwordHash: await this.ports.hashPassword(input.password),
          tokenHash: confirm.hash,
          tokenExpiresAt: new Date(now.getTime() + EMAIL_TOKEN_LIFETIME.email_confirmation),
          now,
        },
        async () => {
          const message = signUpConfirmationEmail(
            link.gymName,
            `${appBaseUrl}/confirm-email/${confirm.token}`,
          );
          await sendEmail({ to: input.email, ...message }).catch(() => {
            throw new EmailFailedError();
          });
        },
      );
    } catch (err) {
      if (err instanceof EmailFailedError) return 'email_failed';
      throw err;
    }
    return 'sent'; // also when 'exists': someone registered the email in the meantime
  }

  /** Signed-in person with an account (FR-038, FR-041). */
  async request(token: string, personId: string): Promise<Schemas['MyJoinRequest']> {
    const link = await this.findLink(token);
    const result = await this.ports.requestAsPerson(personId, link.gymId, this.ports.now());
    if (result === 'member') {
      throw new ConflictError('ALREADY_MEMBER', 'You are already a member of this gym.');
    }
    if (result === 'pending') {
      throw new ConflictError(
        'ALREADY_PENDING',
        'Your request to join this gym is waiting for approval.',
      );
    }
    return {
      id: result.id,
      gymName: link.gymName,
      status: 'pending',
      createdAt: result.createdAt.toISOString(),
    };
  }

  /** FR-040: pending requests from confirmed accounts, with each requester's profile. */
  listPending(admin: GymCaller): Promise<JoinRequest[]> {
    return this.asAdmin(admin, (repo) => repo.listPending());
  }

  /** FR-039: participant membership and an email; if the email fails nothing changes. */
  approve(admin: GymCaller, requestId: string): Promise<void> {
    return this.asAdmin(admin, async (repo) => {
      const request = await repo.getPending(requestId);
      if (!request || !(await repo.decide(requestId, 'approved', admin.personId))) {
        throw new NotFoundError();
      }
      await repo.addParticipant(request.personId);
      const message = joinApprovedEmail(await repo.gymName(), `${this.ports.appBaseUrl}/sign-in`);
      await this.ports.sendEmail({ to: request.email, ...message }).catch(() => {
        throw new EmailFailedError();
      });
    });
  }

  /** FR-039: no membership and no email; the requester sees it in the app. */
  reject(admin: GymCaller, requestId: string): Promise<void> {
    return this.asAdmin(admin, async (repo) => {
      if (!(await repo.getPending(requestId))) throw new NotFoundError();
      await repo.decide(requestId, 'rejected', admin.personId);
    });
  }

  private async findLink(token: string) {
    const link = await this.ports.findActiveLink(hashToken(token));
    if (!link) throw new NotFoundError('This join link is not valid.');
    return link;
  }

  private asAdmin<T>(admin: GymCaller, fn: (repo: JoinRequestRepo) => Promise<T>) {
    return this.ports.inGym({ ...admin, requiredRole: 'admin' }, fn);
  }
}
