import { sql, type Transaction } from 'kysely';

import type { DB } from '../../../src/db/types';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

// FR-002: row-level security is the tenant boundary. These tests talk to the database as
// app_user (the API's role) with the per-transaction settings the scope layer uses.

let t: TestDatabase;
let f: Factories;
let gymA: { id: string };
let gymB: { id: string };
let adminA: { id: string };
let memberB: { id: string };

beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
  gymA = await f.gym();
  gymB = await f.gym();
  adminA = await f.member(gymA.id, 'admin');
  memberB = await f.member(gymB.id, 'participant');
  await f.invitation(gymA.id);
  await f.invitation(gymB.id);
  await f.joinLink(gymA.id);
  await f.joinLink(gymB.id);
  await f.joinRequest(gymB.id, (await f.person()).id);
});
afterAll(() => t.destroy());

async function as<T>(
  settings: { gymId?: string; personId?: string },
  fn: (trx: Transaction<DB>) => Promise<T>,
): Promise<T> {
  return t.db.transaction().execute(async (trx) => {
    await sql`SELECT set_config('app.gym_id', ${settings.gymId ?? ''}, true),
                     set_config('app.person_id', ${settings.personId ?? ''}, true)`.execute(trx);
    return fn(trx);
  });
}

const gymOwnedTables = ['memberships', 'invitations', 'join_links', 'join_requests'] as const;

describe('with app.gym_id set to gym A', () => {
  it.each(gymOwnedTables)('%s returns no gym-B rows', async (table) => {
    const rows = await as({ gymId: gymA.id, personId: adminA.id }, (trx) =>
      trx.selectFrom(table).select('gym_id').execute(),
    );
    expect(rows.every((r) => r.gym_id === gymA.id)).toBe(true);
  });

  it('cannot insert a gym-B membership', async () => {
    const outsider = await f.person();
    await expect(
      as({ gymId: gymA.id, personId: adminA.id }, (trx) =>
        trx
          .insertInto('memberships')
          .values({ gym_id: gymB.id, person_id: outsider.id, role: 'participant' })
          .execute(),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('cannot insert a gym-B invitation', async () => {
    await expect(
      as({ gymId: gymA.id, personId: adminA.id }, (trx) =>
        trx
          .insertInto('invitations')
          .values({
            gym_id: gymB.id,
            email: 'x@example.com',
            role: 'participant',
            token_hash: Buffer.alloc(32, 1),
            expires_at: new Date(),
          })
          .execute(),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('cannot update or delete gym-B rows (they are invisible)', async () => {
    const result = await as({ gymId: gymA.id, personId: adminA.id }, (trx) =>
      trx.updateTable('memberships').set({ role: 'admin' }).where('gym_id', '=', gymB.id).execute(),
    );
    expect(Number(result[0]?.numUpdatedRows)).toBe(0);
  });

  it('sees only gym A and its members among gyms and people', async () => {
    const { gyms, people } = await as({ gymId: gymA.id, personId: adminA.id }, async (trx) => ({
      gyms: await trx.selectFrom('gyms').select('id').execute(),
      people: await trx.selectFrom('people').select('id').execute(),
    }));
    expect(gyms.map((g) => g.id)).toEqual([gymA.id]);
    expect(people.map((p) => p.id)).toEqual([adminA.id]);
  });
});

describe('with no settings', () => {
  it.each([...gymOwnedTables, 'gyms', 'people', 'sessions', 'email_tokens'] as const)(
    '%s returns nothing',
    async (table) => {
      const rows = await as({}, (trx) => trx.selectFrom(table).select('id').execute());
      expect(rows).toEqual([]);
    },
  );
});

describe('person-owned data', () => {
  it("a person sees their own memberships across gyms but not other people's", async () => {
    const both = await f.member(gymA.id);
    await f.membership(gymB.id, both.id);
    const rows = await as({ personId: both.id }, (trx) =>
      trx.selectFrom('memberships').select(['gym_id', 'person_id']).execute(),
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.person_id === both.id)).toBe(true);
  });

  it("cannot read another person's sessions", async () => {
    await f.session(memberB.id);
    const rows = await as({ personId: adminA.id }, (trx) =>
      trx.selectFrom('sessions').selectAll().execute(),
    );
    expect(rows).toEqual([]);
  });

  it('can never read password hashes, even its own (column privileges)', async () => {
    await expect(
      as({ personId: adminA.id }, (trx) =>
        trx.selectFrom('people').select('password_hash').execute(),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('cannot read sign-in attempts at all (platform only)', async () => {
    await expect(
      as({ personId: adminA.id }, (trx) => trx.selectFrom('auth_attempts').selectAll().execute()),
    ).rejects.toThrow(/permission denied/);
  });
});
