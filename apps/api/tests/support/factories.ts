import { randomBytes } from 'node:crypto';

import type { PlatformDatabase } from '../../src/platform/connection';
import { hashPassword } from '../../src/security/passwords';
import { generateToken } from '../../src/security/tokens';

// Test data written straight through the platform connection (bypasses row-level security),
// so tests can set up any state, including other gyms' data.

export const DEFAULT_PASSWORD = 'plum-orbit-candle-9';
let defaultHash: Promise<string> | undefined;
const passwordHash = (password: string) =>
  password === DEFAULT_PASSWORD
    ? (defaultHash ??= hashPassword(DEFAULT_PASSWORD))
    : hashPassword(password);

const unique = () => randomBytes(4).toString('hex');
const DAY = 24 * 60 * 60 * 1000;

type Role = 'admin' | 'participant';

export function factories(platform: PlatformDatabase) {
  async function gym(overrides: { name?: string; status?: 'active' | 'inactive' } = {}) {
    return platform
      .insertInto('gyms')
      .values({ name: overrides.name ?? `Gym ${unique()}`, status: overrides.status ?? 'active' })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async function person(
    overrides: {
      email?: string;
      firstName?: string;
      lastName?: string;
      password?: string;
      confirmed?: boolean;
      isOrchestrator?: boolean;
      signupSource?: 'invitation' | 'join_link' | 'bootstrap';
      createdAt?: Date;
      lastGymId?: string | null;
    } = {},
  ) {
    const password = overrides.password ?? DEFAULT_PASSWORD;
    const row = await platform
      .insertInto('people')
      .values({
        email: overrides.email ?? `person-${unique()}@example.com`,
        first_name: overrides.firstName ?? 'Pat',
        last_name: overrides.lastName ?? 'Example',
        password_hash: await passwordHash(password),
        email_confirmed_at: overrides.confirmed === false ? null : new Date(),
        is_orchestrator: overrides.isOrchestrator ?? false,
        signup_source: overrides.signupSource ?? 'invitation',
        last_gym_id: overrides.lastGymId ?? null,
        ...(overrides.createdAt ? { created_at: overrides.createdAt } : {}),
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return { ...row, password };
  }

  async function membership(gymId: string, personId: string, role: Role = 'participant') {
    return platform
      .insertInto('memberships')
      .values({ gym_id: gymId, person_id: personId, role })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /** A person who belongs to a gym with the given role. */
  async function member(gymId: string, role: Role = 'participant', overrides = {}) {
    const p = await person(overrides);
    await membership(gymId, p.id, role);
    return p;
  }

  async function session(
    personId: string,
    times: { createdAt?: Date; lastSeenAt?: Date } = {},
  ): Promise<{ id: string; token: string }> {
    const { token, hash } = generateToken();
    const row = await platform
      .insertInto('sessions')
      .values({
        person_id: personId,
        token_hash: hash,
        ...(times.createdAt ? { created_at: times.createdAt } : {}),
        ...(times.lastSeenAt ? { last_seen_at: times.lastSeenAt } : {}),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return { id: row.id, token };
  }

  async function invitation(
    gymId: string,
    overrides: {
      email?: string;
      role?: Role;
      status?: 'pending' | 'accepted' | 'declined' | 'revoked';
      expiresAt?: Date;
      invitedBy?: string | null;
    } = {},
  ) {
    const { token, hash } = generateToken();
    const row = await platform
      .insertInto('invitations')
      .values({
        gym_id: gymId,
        email: overrides.email ?? `invitee-${unique()}@example.com`,
        role: overrides.role ?? 'participant',
        token_hash: hash,
        invited_by: overrides.invitedBy ?? null,
        status: overrides.status ?? 'pending',
        expires_at: overrides.expiresAt ?? new Date(Date.now() + 7 * DAY),
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return { ...row, token };
  }

  async function joinLink(gymId: string, overrides: { disabledAt?: Date | null } = {}) {
    const { token, hash } = generateToken();
    const row = await platform
      .insertInto('join_links')
      .values({ gym_id: gymId, token_hash: hash, disabled_at: overrides.disabledAt ?? null })
      .returningAll()
      .executeTakeFirstOrThrow();
    return { ...row, token };
  }

  async function joinRequest(
    gymId: string,
    personId: string,
    overrides: { status?: 'pending' | 'approved' | 'rejected'; decidedAt?: Date | null } = {},
  ) {
    return platform
      .insertInto('join_requests')
      .values({
        gym_id: gymId,
        person_id: personId,
        status: overrides.status ?? 'pending',
        decided_at: overrides.decidedAt ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  return { gym, person, membership, member, session, invitation, joinLink, joinRequest };
}

export type Factories = ReturnType<typeof factories>;
