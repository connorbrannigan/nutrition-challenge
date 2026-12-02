import { generateToken } from '../../security/tokens';
import { RateLimitedError, UnauthenticatedError } from '../errors';

const LOCKOUT_WINDOW_MS = 15 * 60_000; // FR-017
const MAX_FAILURES = 5;
const GENERIC_FAILURE = 'Email or password is not correct.'; // FR-016

export interface SignInPorts {
  findPerson(
    email: string,
  ): Promise<{ id: string; passwordHash: string; confirmed: boolean } | undefined>;
  /** Failed sign-in times for this email after `since`, oldest first. */
  recentFailures(email: string, since: Date): Promise<Date[]>;
  recordFailure(email: string, at: Date): Promise<void>;
  verifyPassword(hash: string, password: string): Promise<boolean>;
  /** A real hash to verify against when the email is unknown. */
  dummyHash(): Promise<string>;
  createSession(personId: string, tokenHash: Buffer, now: Date): Promise<string>;
  now(): Date;
}

export class SignInService {
  constructor(private readonly ports: SignInPorts) {}

  /** FR-015–FR-017. Returns a new session token, or throws one generic error. */
  async signIn(email: string, password: string): Promise<{ personId: string; token: string }> {
    const now = this.ports.now();
    const failures = await this.ports.recentFailures(
      email,
      new Date(now.getTime() - LOCKOUT_WINDOW_MS),
    );
    if (failures.length >= MAX_FAILURES) {
      // Blocked for 15 minutes from the latest failure; attempts while blocked are not
      // recorded, so the block cannot keep growing.
      const latest = failures[failures.length - 1] as Date;
      const remainingMs = latest.getTime() + LOCKOUT_WINDOW_MS - now.getTime();
      throw new RateLimitedError(Math.ceil(remainingMs / 1000));
    }

    const person = await this.ports.findPerson(email);
    // Verify even for unknown emails so the response time does not reveal which exist.
    const passwordOk = await this.ports.verifyPassword(
      person?.passwordHash ?? (await this.ports.dummyHash()),
      password,
    );
    if (!person || !passwordOk || !person.confirmed) {
      await this.ports.recordFailure(email, now);
      throw new UnauthenticatedError(GENERIC_FAILURE);
    }

    const { token, hash } = generateToken();
    await this.ports.createSession(person.id, hash, now);
    return { personId: person.id, token };
  }
}
