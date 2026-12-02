import { ConflictError, EmailFailedError, NotFoundError } from '../../../src/domain/errors';
import { type GymPorts, GymService } from '../../../src/domain/gyms/gyms';
import {
  type OrchestratorPorts,
  OrchestratorService,
} from '../../../src/domain/gyms/orchestrators';
import type { EmailMessage } from '../../../src/email/sender';

const summary = (overrides = {}) => ({
  id: 'g1',
  name: 'Gym',
  status: 'active' as const,
  adminCount: 0,
  adminEmails: [],
  ...overrides,
});

function gymSetup(overrides: Partial<GymPorts> = {}) {
  const sent: EmailMessage[] = [];
  const ports: GymPorts = {
    listGyms: async () => [summary()],
    getGym: async (id) => (id === 'g1' ? summary() : undefined),
    createGymWithAdminInvitation: async (input, beforeCommit) => {
      await beforeCommit(input.name);
      return { id: 'g1' };
    },
    updateGym: async () => 'ok',
    inviteAdmin: async (_gymId, _input, beforeCommit) => {
      await beforeCommit('Gym');
      return 'ok';
    },
    sendEmail: async (m) => void sent.push(m),
    appBaseUrl: 'https://app.test',
    now: () => new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
  return { service: new GymService(ports), sent };
}

describe('GymService', () => {
  it('trims the name and invites the first admin with a 7-day link', async () => {
    let seen: { name: string; expiresAt: Date } | undefined;
    const { service, sent } = gymSetup({
      createGymWithAdminInvitation: async (input, beforeCommit) => {
        seen = input;
        await beforeCommit(input.name);
        return { id: 'g1' };
      },
    });
    await service.create('  Gym  ', 'boss@a.test');
    expect(seen?.name).toBe('Gym');
    expect(seen?.expiresAt).toEqual(new Date('2026-12-08T00:00:00Z'));
    expect(sent[0]?.to).toBe('boss@a.test');
    expect(sent[0]?.text).toMatch(/https:\/\/app\.test\/invitations\/[\w-]{43}/);
  });

  it('maps a taken name to GYM_NAME_TAKEN on create and update', async () => {
    const { service } = gymSetup({
      createGymWithAdminInvitation: async () => 'name_taken',
      updateGym: async () => 'name_taken',
    });
    await expect(service.create('Gym', 'a@b.test')).rejects.toEqual(
      new ConflictError('GYM_NAME_TAKEN', 'A gym with this name already exists.'),
    );
    await expect(service.update('g1', { name: 'Gym' })).rejects.toBeInstanceOf(ConflictError);
  });

  it('turns an email failure into EmailFailedError (the port rolls back)', async () => {
    const { service } = gymSetup({ sendEmail: async () => Promise.reject(new Error('smtp')) });
    await expect(service.create('Gym', 'a@b.test')).rejects.toBeInstanceOf(EmailFailedError);
  });

  it('trims names on update and reports unknown gyms', async () => {
    let changes: object | undefined;
    const { service } = gymSetup({
      updateGym: async (id, c) => {
        changes = c;
        return id === 'g1' ? 'ok' : 'not_found';
      },
    });
    await service.update('g1', { name: ' New ', status: 'inactive' });
    expect(changes).toEqual({ name: 'New', status: 'inactive' });
    await expect(service.update('nope', { status: 'active' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('invites an admin only while the gym has none (FR-046)', async () => {
    const hasAdmin = gymSetup({ inviteAdmin: async () => 'has_admin' }).service;
    await expect(hasAdmin.inviteAdmin('g1', 'a@b.test')).rejects.toEqual(
      new ConflictError('GYM_HAS_ADMIN', 'This gym already has an admin.'),
    );
    const missing = gymSetup({ inviteAdmin: async () => 'not_found' }).service;
    await expect(missing.inviteAdmin('g1', 'a@b.test')).rejects.toBeInstanceOf(NotFoundError);
    const { service, sent } = gymSetup();
    await service.inviteAdmin('g1', 'a@b.test');
    expect(sent).toHaveLength(1);
  });

  it('lists gyms', async () => {
    await expect(gymSetup().service.list()).resolves.toEqual([summary()]);
  });
});

describe('OrchestratorService', () => {
  function setup(overrides: Partial<OrchestratorPorts> = {}) {
    const ports: OrchestratorPorts = {
      list: async () => [{ personId: 'p1', email: 'a@b.test' }],
      findConfirmedPerson: async (email) =>
        email === 'a@b.test' ? { personId: 'p1', email: 'a@b.test' } : undefined,
      grant: async () => undefined,
      revoke: async () => 'ok',
      ...overrides,
    };
    return new OrchestratorService(ports);
  }

  it('adds only existing, confirmed accounts', async () => {
    await expect(setup().add('a@b.test')).resolves.toEqual({ personId: 'p1', email: 'a@b.test' });
    await expect(setup().add('x@b.test')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('never removes the last orchestrator (FR-013)', async () => {
    await expect(setup({ revoke: async () => 'last' }).remove('p1')).rejects.toEqual(
      new ConflictError('LAST_ORCHESTRATOR', 'The platform needs at least one orchestrator.'),
    );
    await expect(setup({ revoke: async () => 'not_found' }).remove('p1')).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(setup().remove('p1')).resolves.toBeUndefined();
  });

  it('lists orchestrators', async () => {
    await expect(setup().list()).resolves.toHaveLength(1);
  });
});
