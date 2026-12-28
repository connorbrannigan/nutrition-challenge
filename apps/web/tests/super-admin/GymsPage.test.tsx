import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { GymsPage } from '../../src/super-admin/GymsPage.tsx';
import { apiError, type FakeAnswer, fakeApi } from '../support/api.ts';

const GYMS = '/api/v1/super-admin/gyms';

const gym = (name: string, removedAt: string | null = null) => ({
  id: `id-${name}`,
  name,
  createdAt: '2026-12-20T15:30:00.000Z',
  removedAt,
});
const removed = (name: string) => gym(name, '2026-12-21T09:00:00.000Z');

/** One page from the API. */
const page = (
  gyms: ReturnType<typeof gym>[],
  { number = 1, active = gyms.length, removedCount = 0 } = {},
): FakeAnswer => ({
  status: 200,
  body: { gyms, page: number, pageSize: 25, counts: { active, removed: removedCount } },
});

const listRoute = (status: 'active' | 'removed', number = 1, gymId?: string) =>
  `GET ${GYMS}?status=${status}&page=${number}${gymId ? `&gymId=${gymId}` : ''}`;

function showGyms(routes: Record<string, FakeAnswer[]>) {
  const api = fakeApi(routes);
  render(<GymsPage />);
  return api;
}

const table = (name = 'Active gyms') => screen.getByRole('table', { name });
const rowNames = (name?: string) =>
  within(table(name))
    .getAllByRole('row')
    .map((row) => row.querySelector('.gym-name')?.textContent);
const rowOf = (name: string, tableName?: string) =>
  within(table(tableName))
    .getAllByRole('row')
    .find((row) => row.querySelector('.gym-name')?.textContent === name) as HTMLElement;
const posts = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((call) => call.route.startsWith('POST'));

describe('the gym table (FR-016, FR-019)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('shows one row per active gym: name, date added beneath, buttons at the right (US2-4)', async () => {
    showGyms({ [listRoute('active')]: [page([gym('Apex'), gym('Iron Works')])] });
    expect(await screen.findByRole('table', { name: 'Active gyms' })).toBeVisible();
    expect(rowNames()).toEqual(['Apex', 'Iron Works']);

    const row = rowOf('Apex');
    const added = row.querySelector('.gym-date time');
    expect(added).toHaveAttribute('datetime', '2026-12-20T15:30:00.000Z');
    expect(added?.textContent).toMatch(/2026/);
    expect(within(row).getByRole('button', { name: 'Remove Apex' })).toBeVisible();
  });

  it('counts active and removed gyms in its header, with Active chosen', async () => {
    showGyms({ [listRoute('active')]: [page([gym('Apex')], { active: 1, removedCount: 3 })] });
    const active = await screen.findByRole('button', { name: 'Active 1' });
    expect(active).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Removed 3' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('switches to removed gyms, each with the date removed and a restore button', async () => {
    showGyms({
      [listRoute('active')]: [page([gym('Apex')], { removedCount: 1 })],
      [listRoute('removed')]: [page([removed('Barbell Club')], { active: 1, removedCount: 1 })],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Removed 1' }));

    const row = within(await screen.findByRole('table', { name: 'Removed gyms' })).getByRole('row');
    expect(row).toHaveTextContent(/Removed/);
    expect(row.querySelector('time')).toHaveAttribute('datetime', '2026-12-21T09:00:00.000Z');
    expect(within(row).getByRole('button', { name: 'Restore Barbell Club' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Removed 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('pages through with Previous and Next', async () => {
    const many = Array.from({ length: 25 }, (_, i) => gym(`Gym ${String(i + 1).padStart(2, '0')}`));
    showGyms({
      [listRoute('active', 1)]: [page(many, { active: 26 })],
      [listRoute('active', 2)]: [page([gym('Gym 26')], { number: 2, active: 26 })],
    });
    await screen.findByRole('table', { name: 'Active gyms' });
    expect(screen.getByText('Page 1 of 2')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Page 2 of 2')).toBeVisible();
    expect(rowNames()).toEqual(['Gym 26']);
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('shows no page buttons when everything fits on one page', async () => {
    showGyms({ [listRoute('active')]: [page([gym('Apex')])] });
    await screen.findByRole('table', { name: 'Active gyms' });
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
  });

  it.each([
    ['active', 'No active gyms. Add the first one with Add gym.'],
    ['removed', 'No removed gyms.'],
  ] as const)('says when there are no %s gyms', async (status, message) => {
    showGyms({ [listRoute('active')]: [page([])], [listRoute('removed')]: [page([])] });
    if (status === 'removed') {
      fireEvent.click(await screen.findByRole('button', { name: 'Removed 0' }));
    }
    expect(await screen.findByText(message)).toBeVisible();
  });

  it('offers to try again when the gyms cannot be loaded', async () => {
    showGyms({ [listRoute('active')]: ['network-error', page([gym('Apex')])] });
    expect(await screen.findByRole('alert')).toHaveTextContent(/can't be reached/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Active gyms' })).toHaveTextContent('Apex');
  });
});

describe('the Add gym window (FR-015, FR-019)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const dialog = () => screen.getByRole('dialog', { name: 'Add a gym' });
  async function openDialog() {
    fireEvent.click(await screen.findByRole('button', { name: 'Add gym' }));
    return dialog();
  }
  function save(name: string) {
    fireEvent.change(within(dialog()).getByLabelText('Gym name'), { target: { value: name } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
  }

  it('opens with the name field ready to type in', async () => {
    showGyms({ [listRoute('active')]: [page([])] });
    const window = await openDialog();
    expect(window).toHaveAttribute('aria-modal', 'true');
    expect(within(window).getByLabelText('Gym name')).toHaveFocus();
  });

  it('adds the gym, closes, and opens the page holding it (US2-1)', async () => {
    const api = showGyms({
      [listRoute('active')]: [page([gym('Apex')])],
      [`POST ${GYMS}`]: [{ status: 201, body: gym('Iron Works') }],
      [listRoute('active', 1, 'id-Iron Works')]: [page([gym('Apex'), gym('Iron Works')])],
    });
    await openDialog();
    save('  Iron Works ');

    expect(await screen.findByRole('status')).toHaveTextContent('Iron Works added.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rowNames()).toEqual(['Apex', 'Iron Works']);
    expect(api.calls).toContainEqual({ route: `POST ${GYMS}`, body: { name: '  Iron Works ' } });
  });

  it.each([
    [
      'a name already used (US2-2)',
      'A gym with that name already exists.',
      apiError(409, 'gym_name_taken', 'A gym with that name already exists.'),
    ],
    [
      "a removed gym's name (US3-6)",
      'A removed gym has that name. Restore it from Removed gyms instead.',
      apiError(
        409,
        'gym_name_taken_by_removed_gym',
        'A removed gym has that name. Restore it from Removed gyms instead.',
      ),
    ],
  ])('keeps the window open with the message for %s', async (_case, message, answer) => {
    showGyms({ [listRoute('active')]: [page([gym('Iron Works')])], [`POST ${GYMS}`]: [answer] });
    await openDialog();
    save('iron works');
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(message);
    expect(within(dialog()).getByLabelText('Gym name')).toHaveValue('iron works');
  });

  it('shows the field message for a name that breaks the rules (US2-3)', async () => {
    showGyms({
      [listRoute('active')]: [page([])],
      [`POST ${GYMS}`]: [
        apiError(400, 'validation_failed', 'Check the highlighted details.', {
          name: 'Enter a gym name of 1 to 100 characters.',
        }),
      ],
    });
    await openDialog();
    save('');
    await within(dialog()).findByRole('alert');
    expect(within(dialog()).getByLabelText('Gym name')).toHaveAccessibleDescription(
      'Enter a gym name of 1 to 100 characters.',
    );
  });

  it.each([
    ['Cancel', () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => fireEvent.keyDown(dialog(), { key: 'Escape' })],
  ])('closes on %s, sends nothing, and returns focus to Add gym', async (_case, close) => {
    const api = showGyms({ [listRoute('active')]: [page([])] });
    await openDialog();
    close();
    expect(screen.queryByRole('dialog')).toBeNull();
    // Radix moves focus back just after the window closes.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add gym' })).toHaveFocus());
    expect(posts(api)).toEqual([]);
  });
});

describe('removing and restoring (FR-014, FR-017, FR-025)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('asks over the row, naming the gym, and cancelling sends nothing (US3-1, US3-2)', async () => {
    const api = showGyms({ [listRoute('active')]: [page([gym('Barbell Club')])] });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Barbell Club' }));

    const question = within(table()).getByRole('group', { name: 'Remove Barbell Club?' });
    expect(question.closest('tr')).toBe(within(table()).getByRole('row'));
    expect(within(question).getByRole('button', { name: 'Yes, remove' })).toHaveFocus();

    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Remove Barbell Club?' })).toBeNull();
    expect(posts(api)).toEqual([]);
  });

  it('removes on confirmation, and the counts follow (US3-3)', async () => {
    showGyms({
      [listRoute('active')]: [
        page([gym('Apex'), gym('Barbell Club')]),
        page([gym('Apex')], { active: 1, removedCount: 1 }),
      ],
      [`POST ${GYMS}/id-Barbell Club/remove`]: [{ status: 200, body: removed('Barbell Club') }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Barbell Club' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Barbell Club removed.');
    expect(await screen.findByRole('button', { name: 'Removed 1' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Active 1' })).toBeVisible();
    expect(rowNames()).toEqual(['Apex']);
  });

  it('restores a removed gym (US3-4)', async () => {
    showGyms({
      [listRoute('active')]: [page([], { active: 0, removedCount: 1 })],
      [listRoute('removed')]: [
        page([removed('Barbell Club')], { active: 0, removedCount: 1 }),
        page([], { active: 1, removedCount: 0 }),
      ],
      [`POST ${GYMS}/id-Barbell Club/restore`]: [{ status: 200, body: gym('Barbell Club') }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Removed 1' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore Barbell Club' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Barbell Club restored.');
    expect(await screen.findByRole('button', { name: 'Active 1' })).toBeVisible();
    expect(screen.getByText('No removed gyms.')).toBeVisible();
  });

  it('says when a gym is already removed, and refreshes (US3-5)', async () => {
    showGyms({
      [listRoute('active')]: [
        page([gym('Barbell Club')]),
        page([], { active: 0, removedCount: 1 }),
      ],
      [`POST ${GYMS}/id-Barbell Club/remove`]: [
        apiError(409, 'gym_already_removed', 'That gym is already removed.'),
      ],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Barbell Club' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That gym is already removed.');
    expect(await screen.findByRole('button', { name: 'Removed 1' })).toBeVisible();
  });

  it('hides a success message after 5 seconds, but keeps a refusal (FR-025)', async () => {
    jest.useFakeTimers();
    showGyms({
      [listRoute('active')]: [page([gym('Apex'), gym('Barbell Club')])],
      [`POST ${GYMS}/id-Apex/remove`]: [{ status: 200, body: removed('Apex') }],
      [`POST ${GYMS}/id-Barbell Club/remove`]: [
        apiError(409, 'gym_already_removed', 'That gym is already removed.'),
      ],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Apex' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));
    await screen.findByRole('status');

    act(() => jest.advanceTimersByTime(4900));
    expect(screen.getByRole('status')).toHaveTextContent('Apex removed.');
    act(() => jest.advanceTimersByTime(100));
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Barbell Club' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));
    await screen.findByRole('alert');
    act(() => jest.advanceTimersByTime(10_000));
    expect(screen.getByRole('alert')).toHaveTextContent('That gym is already removed.');
  });
});
