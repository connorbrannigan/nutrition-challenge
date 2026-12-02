import { withGymScope, withPersonScope } from '../../../src/db/scope';
import { NotFoundError } from '../../../src/domain/errors';
import { createTestDatabase, type TestDatabase } from '../../support/db';
import { type Factories, factories } from '../../support/factories';

let t: TestDatabase;
let f: Factories;
beforeAll(async () => {
  t = await createTestDatabase();
  f = factories(t.platform);
});
afterAll(() => t.destroy());

const countMembers = (gymId: string, personId: string, requiredRole?: 'admin') =>
  withGymScope(t.db, { gymId, personId, requiredRole }, (trx) =>
    trx.selectFrom('memberships').select('person_id').execute(),
  );

describe('withGymScope (FR-002, FR-005, FR-021)', () => {
  it("runs with the gym's data visible for a member", async () => {
    const gym = await f.gym();
    const p = await f.member(gym.id);
    const other = await f.member(gym.id);
    const rows = await countMembers(gym.id, p.id);
    expect(rows.map((r) => r.person_id).sort()).toEqual([p.id, other.id].sort());
  });

  it('passes the caller role to the callback', async () => {
    const gym = await f.gym();
    const admin = await f.member(gym.id, 'admin');
    await expect(
      withGymScope(t.db, { gymId: gym.id, personId: admin.id }, async (_trx, role) => role),
    ).resolves.toBe('admin');
  });

  it('refuses a non-member with NotFoundError', async () => {
    const gym = await f.gym();
    const outsider = await f.member((await f.gym()).id);
    await expect(countMembers(gym.id, outsider.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('refuses members of an inactive gym (FR-005)', async () => {
    const gym = await f.gym({ status: 'inactive' });
    const p = await f.member(gym.id, 'admin');
    await expect(countMembers(gym.id, p.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('refuses a participant when admin is required', async () => {
    const gym = await f.gym();
    const p = await f.member(gym.id, 'participant');
    await expect(countMembers(gym.id, p.id, 'admin')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('sees role changes immediately (checked on every call)', async () => {
    const gym = await f.gym();
    const p = await f.member(gym.id, 'admin');
    await expect(countMembers(gym.id, p.id, 'admin')).resolves.toBeDefined();
    await t.platform
      .updateTable('memberships')
      .set({ role: 'participant' })
      .where('person_id', '=', p.id)
      .execute();
    await expect(countMembers(gym.id, p.id, 'admin')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rolls back everything when the callback throws', async () => {
    const gym = await f.gym();
    const admin = await f.member(gym.id, 'admin');
    await expect(
      withGymScope(t.db, { gymId: gym.id, personId: admin.id }, async (trx) => {
        await trx.updateTable('memberships').set({ role: 'participant' }).execute();
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const row = await t.platform
      .selectFrom('memberships')
      .select('role')
      .where('person_id', '=', admin.id)
      .executeTakeFirstOrThrow();
    expect(row.role).toBe('admin');
  });
});

describe('withPersonScope', () => {
  it("sees the person's own row and not others'", async () => {
    const me = await f.person();
    await f.person();
    const rows = await withPersonScope(t.db, me.id, (trx) =>
      trx.selectFrom('people').select('id').execute(),
    );
    expect(rows.map((r) => r.id)).toEqual([me.id]);
  });
});
