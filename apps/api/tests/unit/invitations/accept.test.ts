import {
  ConflictError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '../../../src/domain/errors';
import {
  InvitationAcceptanceService,
  type InvitationPorts,
} from '../../../src/domain/invitations/accept';

const invitation = {
  id: 'i1',
  gymId: 'g1',
  gymName: 'Gym',
  email: 'pat@a.test',
  role: 'admin' as const,
};

function setup(overrides: Partial<InvitationPorts> = {}) {
  const calls: string[] = [];
  const ports: InvitationPorts = {
    findPendingInvitation: async () => invitation,
    findPendingInvitationById: async () => invitation,
    personIdByEmail: async () => undefined,
    emailOf: async () => 'pat@a.test',
    createAccountAndAccept: async () => {
      calls.push('create');
      return { personId: 'new' };
    },
    acceptForExisting: async () => {
      calls.push('accept');
      return 'ok';
    },
    decline: async () => 'ok',
    hashPassword: async (p) => `hash(${p})`,
    createSession: async () => undefined,
    now: () => new Date(),
    ...overrides,
  };
  return { service: new InvitationAcceptanceService(ports), calls };
}

const newAccount = { firstName: ' Pat ', lastName: 'Lee', password: 'quiet-meadow-lantern' };

it('previews a pending invitation, or 404', async () => {
  await expect(setup().service.preview('tok')).resolves.toEqual({
    gymName: 'Gym',
    role: 'admin',
    email: 'pat@a.test',
    accountExists: false,
  });
  const gone = setup({ findPendingInvitation: async () => undefined }).service;
  await expect(gone.preview('tok')).rejects.toBeInstanceOf(NotFoundError);
});

describe('new account branch', () => {
  it('creates the account with trimmed names and a hashed password, and signs in', async () => {
    let created: Record<string, unknown> | undefined;
    const { service } = setup({
      createAccountAndAccept: async (input) => {
        created = input;
        return { personId: 'new' };
      },
    });
    const result = await service.acceptAsNewPerson('tok', newAccount);
    expect(created).toMatchObject({
      firstName: 'Pat',
      lastName: 'Lee',
      passwordHash: 'hash(quiet-meadow-lantern)',
      invitationId: 'i1',
    });
    expect(result.personId).toBe('new');
    expect(result.token).toMatch(/^[\w-]{43}$/);
  });

  it('checks the password policy before anything is written', async () => {
    const { service, calls } = setup();
    await expect(
      service.acceptAsNewPerson('tok', { ...newAccount, password: 'password1234' }),
    ).rejects.toEqual(new ValidationError({ password: 'This password is too common.' }));
    expect(calls).toEqual([]);
  });

  it('refuses when the email already has an account', async () => {
    const { service } = setup({ personIdByEmail: async () => 'existing' });
    await expect(service.acceptAsNewPerson('tok', newAccount)).rejects.toMatchObject({
      code: 'ACCOUNT_EXISTS',
    });
  });

  it('is single use: a lost race reads as not found', async () => {
    const { service } = setup({ createAccountAndAccept: async () => 'gone' });
    await expect(service.acceptAsNewPerson('tok', newAccount)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe('existing account branch', () => {
  it('requires a signed-in caller', async () => {
    await expect(setup().service.acceptAsSignedInPerson('tok', null)).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it('requires the invited email, ignoring case', async () => {
    const wrong = setup({ emailOf: async () => 'other@a.test' }).service;
    const error = await wrong.acceptAsSignedInPerson('tok', 'p1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ code: 'WRONG_ACCOUNT' });
    const { service, calls } = setup({ emailOf: async () => 'PAT@a.test' });
    await service.acceptAsSignedInPerson('tok', 'p1');
    expect(calls).toEqual(['accept']);
  });

  it('is single use', async () => {
    const { service } = setup({ acceptForExisting: async () => 'gone' });
    await expect(service.acceptAsSignedInPerson('tok', 'p1')).rejects.toBeInstanceOf(NotFoundError);
  });
});

it('declines, or 404 if the invitation is no longer pending', async () => {
  await expect(setup().service.decline('tok')).resolves.toBeUndefined();
  const gone = setup({ decline: async () => 'gone' }).service;
  await expect(gone.decline('tok')).rejects.toBeInstanceOf(NotFoundError);
});

describe('in the app (FR-010)', () => {
  it('accepts or declines an invitation to the signed-in person’s email', async () => {
    const { service, calls } = setup({ emailOf: async () => 'PAT@a.test' });
    await service.acceptInApp('i1', 'p1');
    expect(calls).toEqual(['accept']);
    await expect(service.declineInApp('i1', 'p1')).resolves.toBeUndefined();
  });

  it('treats someone else’s, used or unknown invitations as not found', async () => {
    const other = setup({ emailOf: async () => 'someone@else.test' }).service;
    await expect(other.acceptInApp('i1', 'p1')).rejects.toBeInstanceOf(NotFoundError);
    await expect(other.declineInApp('i1', 'p1')).rejects.toBeInstanceOf(NotFoundError);
    const missing = setup({ findPendingInvitationById: async () => undefined }).service;
    await expect(missing.acceptInApp('i1', 'p1')).rejects.toBeInstanceOf(NotFoundError);
    const used = setup({ acceptForExisting: async () => 'gone', decline: async () => 'gone' });
    await expect(used.service.acceptInApp('i1', 'p1')).rejects.toBeInstanceOf(NotFoundError);
    await expect(used.service.declineInApp('i1', 'p1')).rejects.toBeInstanceOf(NotFoundError);
  });
});
