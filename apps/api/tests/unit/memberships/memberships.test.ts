import { NotFoundError } from '../../../src/domain/errors';
import type { InGym } from '../../../src/domain/gym-scope';
import {
  type Member,
  type MembershipRepo,
  MembershipService,
} from '../../../src/domain/memberships/memberships';

const member = (personId: string, role: Member['role']): Member => ({
  personId,
  firstName: 'A',
  lastName: 'B',
  email: `${personId}@x.test`,
  role,
  joinedAt: new Date(),
});

/** An in-memory gym; the caller's role comes from the same list. */
function setup(members: Member[]) {
  const calls: string[] = [];
  const repo: MembershipRepo = {
    list: async () => members,
    get: async (id) => members.find((m) => m.personId === id),
    lockAdminIds: async () => members.filter((m) => m.role === 'admin').map((m) => m.personId),
    setRole: async (id, role) => void calls.push(`setRole ${id} ${role}`),
    remove: async (id) => void calls.push(`remove ${id}`),
    clearOwnLastGym: async (id) => void calls.push(`clearLastGym ${id}`),
  };
  const inGym: InGym<MembershipRepo> = async (caller, fn) => {
    const role = members.find((m) => m.personId === caller.personId)?.role;
    if (!role || (caller.requiredRole === 'admin' && role !== 'admin')) throw new NotFoundError();
    return fn(repo, role);
  };
  return { service: new MembershipService({ inGym }), calls };
}

const as = (personId: string) => ({ gymId: 'g', personId });
const code = (c: string) => expect.objectContaining({ code: c });

describe('changeRole (FR-012)', () => {
  it('refuses to demote the last admin, including yourself', async () => {
    const { service, calls } = setup([member('a', 'admin'), member('p', 'participant')]);
    await expect(service.changeRole(as('a'), 'a', 'participant')).rejects.toEqual(
      code('LAST_ADMIN'),
    );
    expect(calls).toEqual([]);
  });

  it('demotes when another admin remains; promoting needs no check', async () => {
    const { service, calls } = setup([member('a', 'admin'), member('b', 'admin')]);
    await expect(service.changeRole(as('a'), 'b', 'participant')).resolves.toMatchObject({
      role: 'participant',
    });
    expect(calls).toEqual(['setRole b participant']);
  });

  it('does nothing when the role is unchanged, and 404 for non-members', async () => {
    const { service, calls } = setup([member('a', 'admin')]);
    await service.changeRole(as('a'), 'a', 'admin');
    expect(calls).toEqual([]);
    await expect(service.changeRole(as('a'), 'x', 'admin')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('participants cannot manage members', async () => {
    const { service } = setup([member('a', 'admin'), member('p', 'participant')]);
    await expect(service.list(as('p'))).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.get(as('p'), 'a')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('remove', () => {
  it('refuses self-removal before touching the gym', async () => {
    const { service } = setup([]);
    await expect(service.remove(as('a'), 'a')).rejects.toEqual(code('CANNOT_REMOVE_SELF'));
  });

  it('removes participants and other admins', async () => {
    const { service, calls } = setup([
      member('a', 'admin'),
      member('b', 'admin'),
      member('p', 'participant'),
    ]);
    await service.remove(as('a'), 'p');
    await service.remove(as('a'), 'b');
    expect(calls).toEqual(['remove p', 'remove b']);
  });

  it('404 for someone who is not a member', async () => {
    const { service } = setup([member('a', 'admin')]);
    await expect(service.remove(as('a'), 'x')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('leave (FR-044)', () => {
  it('a participant leaves and their last-used gym is cleared', async () => {
    const { service, calls } = setup([member('p', 'participant')]);
    await service.leave(as('p'));
    expect(calls).toEqual(['remove p', 'clearLastGym p']);
  });

  it('an admin cannot leave', async () => {
    const { service } = setup([member('a', 'admin'), member('b', 'admin')]);
    await expect(service.leave(as('a'))).rejects.toEqual(code('ADMIN_CANNOT_LEAVE'));
  });

  it('a non-member gets 404', async () => {
    const { service } = setup([]);
    await expect(service.leave(as('x'))).rejects.toBeInstanceOf(NotFoundError);
  });
});
