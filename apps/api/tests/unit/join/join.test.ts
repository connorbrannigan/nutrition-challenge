import { EmailFailedError, NotFoundError, ValidationError } from '../../../src/domain/errors';
import type { InGym } from '../../../src/domain/gym-scope';
import { type JoinLinkRepo, JoinLinkService } from '../../../src/domain/join/join-links';
import {
  type JoinRequest,
  type JoinRequestPorts,
  type JoinRequestRepo,
  JoinRequestService,
} from '../../../src/domain/join/join-requests';

const asAdmin =
  <R>(repo: R): InGym<R> =>
  (_caller, fn) =>
    fn(repo, 'admin');
const admin = { gymId: 'g', personId: 'a' };

describe('JoinLinkService (FR-036)', () => {
  it('replacing disables the current link before creating a new one', async () => {
    const calls: string[] = [];
    const repo: JoinLinkRepo = {
      active: async () => undefined,
      disable: async () => void calls.push('disable'),
      insert: async () => {
        calls.push('insert');
        return { createdAt: new Date(0) };
      },
    };
    const service = new JoinLinkService({
      inGym: asAdmin(repo),
      findActiveLink: async () => undefined,
      appBaseUrl: 'https://app.test',
    });
    const { url } = await service.create(admin);
    expect(url).toMatch(/^https:\/\/app\.test\/join\/[A-Za-z0-9_-]{43}$/);
    expect(calls).toEqual(['disable', 'insert']);
    await expect(service.status(admin)).resolves.toEqual({ active: false });
    await expect(service.preview('t')).rejects.toBeInstanceOf(NotFoundError);
  });
});

const request: JoinRequest = {
  id: 'r',
  personId: 'p',
  firstName: 'Q',
  lastName: 'R',
  email: 'q@x.test',
  createdAt: new Date(),
};

function joinRequests(
  overrides: Partial<JoinRequestPorts> = {},
  repo: Partial<JoinRequestRepo> = {},
) {
  const calls: string[] = [];
  const fullRepo: JoinRequestRepo = {
    gymName: async () => 'Gym',
    listPending: async () => [request],
    getPending: async (id) => (id === 'r' ? request : undefined),
    decide: async (id, status) => {
      calls.push(`${status} ${id}`);
      return true;
    },
    addParticipant: async (id) => void calls.push(`member ${id}`),
    ...repo,
  };
  const ports: JoinRequestPorts = {
    inGym: asAdmin(fullRepo),
    findActiveLink: async () => ({ gymId: 'g', gymName: 'Gym' }),
    personIdByEmail: async () => undefined,
    createSignUp: async (_input, beforeCommit) => {
      await beforeCommit();
      calls.push('signUp');
      return 'ok';
    },
    requestAsPerson: async () => ({ id: 'r', createdAt: new Date(0) }),
    hashPassword: async (p) => `hash(${p})`,
    sendEmail: async (m) => void calls.push(`email ${m.to}: ${m.subject}`),
    appBaseUrl: 'https://app.test',
    now: () => new Date(0),
    ...overrides,
  };
  return { service: new JoinRequestService(ports), calls };
}

const signUp = {
  firstName: 'Q',
  lastName: 'R',
  email: 'q@x.test',
  password: 'quiet-meadow-lantern',
};

describe('JoinRequestService', () => {
  it('signs up a new person with a confirmation email', async () => {
    const { service, calls } = joinRequests();
    await expect(service.signUp('t', signUp)).resolves.toBe('sent');
    expect(calls).toEqual(['email q@x.test: Confirm your email address', 'signUp']);
  });

  it('reports a failed email without saving, and never throws it', async () => {
    const failing = { sendEmail: async () => Promise.reject(new Error('smtp down')) };
    const { service, calls } = joinRequests(failing);
    await expect(service.signUp('t', signUp)).resolves.toBe('email_failed');
    expect(calls).toEqual([]);
    const existing = joinRequests({ ...failing, personIdByEmail: async () => 'p' }).service;
    await expect(existing.signUp('t', signUp)).resolves.toBe('email_failed');
  });

  it('rethrows unexpected sign-up errors', async () => {
    const broken = joinRequests({ createSignUp: async () => Promise.reject(new Error('db')) });
    await expect(broken.service.signUp('t', signUp)).rejects.toThrow('db');
  });

  it('checks the password rules and the link', async () => {
    const { service } = joinRequests({ findActiveLink: async () => undefined });
    await expect(service.signUp('t', { ...signUp, password: 'short' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(service.signUp('t', signUp)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.request('t', 'p')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('maps request outcomes to 409 codes (FR-041)', async () => {
    for (const [result, code] of [
      ['member', 'ALREADY_MEMBER'],
      ['pending', 'ALREADY_PENDING'],
    ] as const) {
      const { service } = joinRequests({ requestAsPerson: async () => result });
      await expect(service.request('t', 'p')).rejects.toMatchObject({ code });
    }
  });

  it('approve: pending → approved, membership, then email; reject sends nothing', async () => {
    const { service, calls } = joinRequests();
    await service.approve(admin, 'r');
    await service.reject(admin, 'r');
    expect(calls).toEqual([
      'approved r',
      'member p',
      "email q@x.test: You've joined Gym",
      'rejected r',
    ]);
  });

  it('approve fails with EmailFailedError so the transaction rolls back', async () => {
    const { service } = joinRequests({ sendEmail: async () => Promise.reject(new Error('x')) });
    await expect(service.approve(admin, 'r')).rejects.toBeInstanceOf(EmailFailedError);
  });

  it('only pending requests can be decided', async () => {
    const { service } = joinRequests();
    await expect(service.approve(admin, 'gone')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.reject(admin, 'gone')).rejects.toBeInstanceOf(NotFoundError);
    const raced = joinRequests({}, { decide: async () => false }).service;
    await expect(raced.approve(admin, 'r')).rejects.toBeInstanceOf(NotFoundError);
  });
});
