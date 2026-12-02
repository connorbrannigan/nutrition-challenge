import {
  type AccountDeletionPorts,
  AccountDeletionService,
} from '../../../src/domain/accounts/deletion';
import { WrongPasswordError } from '../../../src/domain/errors';

function setup(overrides: Partial<AccountDeletionPorts> = {}) {
  const deleteAccount = jest.fn(async () => 'deleted' as const);
  const ports: AccountDeletionPorts = {
    passwordHashOf: async () => 'hash',
    verifyPassword: async (_hash, password) => password === 'right',
    deleteAccount,
    now: () => new Date(0),
    ...overrides,
  };
  return { service: new AccountDeletionService(ports), deleteAccount };
}

it('checks the password before deleting anything', async () => {
  const { service, deleteAccount } = setup();
  await expect(service.delete('p', 'wrong')).rejects.toBeInstanceOf(WrongPasswordError);
  expect(deleteAccount).not.toHaveBeenCalled();
  await service.delete('p', 'right');
  expect(deleteAccount).toHaveBeenCalledWith('p', new Date(0));
});

it('names the gyms where the person is the only admin (FR-034)', async () => {
  const { service } = setup({ deleteAccount: async () => ({ onlyAdminOf: ['A Gym', 'B Gym'] }) });
  await expect(service.delete('p', 'right')).rejects.toMatchObject({
    code: 'ONLY_ADMIN',
    message: expect.stringContaining('A Gym, B Gym'),
  });
});
