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

const noGyms: FakeAnswer = { status: 200, body: { gyms: [] } };

function showGyms(
  listed: FakeAnswer[],
  added: FakeAnswer[] = [],
  more: Record<string, FakeAnswer[]> = {},
) {
  const api = fakeApi({
    [`GET ${GYMS}?status=active`]: listed,
    [`GET ${GYMS}?status=removed`]: [noGyms],
    [`POST ${GYMS}`]: added,
    ...more,
  });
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

  it('suggests restoring when a removed gym has the name (US3-6)', async () => {
    showGyms(
      [noGyms],
      [
        apiError(
          409,
          'gym_name_taken_by_removed_gym',
          'A removed gym has that name. Restore it from Removed gyms instead.',
        ),
      ],
    );
    await screen.findByText(/No gyms yet/);
    addGym('Iron Works');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Restore it/);
  });
});

describe('the gyms page: removing and restoring (FR-014, FR-017, FR-019)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const removed = (name: string, removedAt = '2026-12-21T09:00:00.000Z') => ({
    ...gym(name),
    removedAt,
  });
  const removedList = () => screen.getByRole('list', { name: 'Removed gyms' });
  const row = (list: HTMLElement, name: string) =>
    within(list)
      .getAllByRole('listitem')
      .find((item) => item.querySelector('.gym-name')?.textContent === name) as HTMLElement;

  it('asks for confirmation naming the gym, and cancelling sends nothing (US3-1, US3-2)', async () => {
    const api = showGyms([{ status: 200, body: { gyms: [gym('Barbell Club')] } }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Barbell Club' }));

    const confirm = screen.getByRole('group', { name: 'Remove Barbell Club?' });
    expect(confirm).toHaveTextContent(/Remove Barbell Club\?/);
    expect(within(confirm).getByRole('button', { name: 'Yes, remove' })).toHaveFocus();

    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Remove Barbell Club?' })).toBeNull();
    expect(api.calls.filter((call) => call.route.startsWith('POST'))).toEqual([]);
    expect(within(gymList()).getByText('Barbell Club')).toBeVisible();
  });

  it('moves a confirmed removal to Removed, with its date (US3-3)', async () => {
    const api = showGyms(
      [{ status: 200, body: { gyms: [gym('Apex'), gym('Barbell Club')] } }],
      [],
      {
        [`POST ${GYMS}/id-Barbell Club/remove`]: [{ status: 200, body: removed('Barbell Club') }],
      },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Barbell Club' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Barbell Club removed.');
    expect(within(gymList()).queryByText('Barbell Club')).toBeNull();
    const item = row(removedList(), 'Barbell Club');
    expect(item.querySelector('time')).toHaveAttribute('datetime', '2026-12-21T09:00:00.000Z');
    expect(item).toHaveTextContent(/Removed/);
    expect(api.calls).toContainEqual({
      route: `POST ${GYMS}/id-Barbell Club/remove`,
      body: undefined,
    });
  });

  it('lists removed gyms with a restore button that moves them back (US3-4)', async () => {
    fakeApi({
      [`GET ${GYMS}?status=active`]: [{ status: 200, body: { gyms: [gym('Apex')] } }],
      [`GET ${GYMS}?status=removed`]: [{ status: 200, body: { gyms: [removed('Barbell Club')] } }],
      [`POST ${GYMS}/id-Barbell Club/restore`]: [{ status: 200, body: gym('Barbell Club') }],
    });
    render(<GymsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Restore Barbell Club' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Barbell Club restored.');
    expect(
      within(gymList())
        .getAllByRole('listitem')
        .map((item) => item.querySelector('.gym-name')?.textContent),
    ).toEqual(['Apex', 'Barbell Club']);
    expect(screen.getByText('No removed gyms.')).toBeVisible();
  });

  it('says when a gym is already removed, and refreshes the lists (US3-5)', async () => {
    showGyms(
      [
        { status: 200, body: { gyms: [gym('Barbell Club')] } },
        { status: 200, body: { gyms: [] } },
      ],
      [],
      {
        [`GET ${GYMS}?status=removed`]: [
          noGyms,
          { status: 200, body: { gyms: [removed('Barbell Club')] } },
        ],
        [`POST ${GYMS}/id-Barbell Club/remove`]: [
          apiError(409, 'gym_already_removed', 'That gym is already removed.'),
        ],
      },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Barbell Club' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That gym is already removed.');
    expect(await screen.findByRole('list', { name: 'Removed gyms' })).toHaveTextContent(
      'Barbell Club',
    );
    expect(screen.getByText(/No gyms yet/)).toBeVisible();
  });
});
