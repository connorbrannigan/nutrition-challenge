import { fireEvent, render, screen, within } from '@testing-library/react';

import { GymsPage } from '../../src/super-admin/GymsPage.tsx';
import { apiError, type FakeAnswer, fakeApi } from '../support/api.ts';

const GYMS = '/api/v1/super-admin/gyms';

const gym = (name: string, createdAt = '2026-12-20T15:30:00.000Z') => ({
  id: `id-${name}`,
  name,
  createdAt,
  removedAt: null,
});

function showGyms(listed: FakeAnswer[], added: FakeAnswer[] = []) {
  const api = fakeApi({ [`GET ${GYMS}?status=active`]: listed, [`POST ${GYMS}`]: added });
  render(<GymsPage />);
  return api;
}

const gymList = () => screen.getByRole('list', { name: 'Gyms' });

function addGym(name: string) {
  fireEvent.change(screen.getByLabelText('Gym name'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Add gym' }));
}

describe('the gyms page: adding and listing (FR-015, FR-016, FR-019)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('lists each gym with the date it was added (US2-4)', async () => {
    showGyms([{ status: 200, body: { gyms: [gym('Apex'), gym('Iron Works')] } }]);
    const items = within(await screen.findByRole('list', { name: 'Gyms' })).getAllByRole(
      'listitem',
    );
    expect(items.map((item) => item.querySelector('.gym-name')?.textContent)).toEqual([
      'Apex',
      'Iron Works',
    ]);
    const added = items[0]?.querySelector('time');
    expect(added).toHaveAttribute('datetime', '2026-12-20T15:30:00.000Z');
    expect(added?.textContent).toMatch(/2026/);
  });

  it('says when there are no gyms yet', async () => {
    showGyms([{ status: 200, body: { gyms: [] } }]);
    expect(await screen.findByText('No gyms yet. Add the first one below.')).toBeVisible();
  });

  it('adds a gym into the list, in name order, and clears the field (US2-1)', async () => {
    const api = showGyms(
      [{ status: 200, body: { gyms: [gym('Apex'), gym('Zenith')] } }],
      [{ status: 201, body: gym('Iron Works') }],
    );
    await screen.findByRole('list', { name: 'Gyms' });

    addGym('  Iron Works ');

    expect(await screen.findByRole('status')).toHaveTextContent('Iron Works added.');
    expect(
      within(gymList())
        .getAllByRole('listitem')
        .map((item) => item.querySelector('.gym-name')?.textContent),
    ).toEqual(['Apex', 'Iron Works', 'Zenith']);
    expect(screen.getByLabelText('Gym name')).toHaveValue('');
    expect(api.calls).toContainEqual({ route: `POST ${GYMS}`, body: { name: '  Iron Works ' } });
  });

  it('adds the first gym when the list was empty', async () => {
    showGyms([{ status: 200, body: { gyms: [] } }], [{ status: 201, body: gym('Apex') }]);
    await screen.findByText(/No gyms yet/);
    addGym('Apex');
    expect(await screen.findByRole('list', { name: 'Gyms' })).toHaveTextContent('Apex');
  });

  it('shows the message when the name is taken, and keeps what was typed (US2-2)', async () => {
    showGyms(
      [{ status: 200, body: { gyms: [gym('Iron Works')] } }],
      [apiError(409, 'gym_name_taken', 'A gym with that name already exists.')],
    );
    await screen.findByRole('list', { name: 'Gyms' });
    addGym('iron works');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A gym with that name already exists.',
    );
    expect(screen.getByLabelText('Gym name')).toHaveValue('iron works');
    expect(within(gymList()).getAllByRole('listitem')).toHaveLength(1);
  });

  it('shows the field message for a name that breaks the rules (US2-3)', async () => {
    showGyms(
      [{ status: 200, body: { gyms: [] } }],
      [
        apiError(400, 'validation_failed', 'Check the highlighted details.', {
          name: 'Enter a gym name of 1 to 100 characters.',
        }),
      ],
    );
    await screen.findByText(/No gyms yet/);
    addGym('');
    await screen.findByRole('alert');
    expect(screen.getByLabelText('Gym name')).toHaveAccessibleDescription(
      'Enter a gym name of 1 to 100 characters.',
    );
  });

  it('offers to try again when the list cannot be loaded', async () => {
    showGyms(['network-error', { status: 200, body: { gyms: [gym('Apex')] } }]);
    expect(await screen.findByRole('alert')).toHaveTextContent(/can't be reached/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('list', { name: 'Gyms' })).toHaveTextContent('Apex');
  });
});
