import { fireEvent, render, screen, within } from '@testing-library/react';

import { SuperAdminApp } from '../../src/super-admin/SuperAdminApp.tsx';
import { ThemeProvider } from '../../src/theme.tsx';
import { ada, apiError, type FakeAnswer, fakeApi } from '../support/api.ts';
import { fakeDeviceTheme } from '../support/media.ts';

const SESSION = '/api/v1/super-admin/session';
const PROFILE = '/api/v1/super-admin/profile';
const PASSWORD = '/api/v1/super-admin/password';

async function openAccount(routes: Record<string, FakeAnswer[]>) {
  const api = fakeApi({ [`GET ${SESSION}`]: [{ status: 200, body: ada }], ...routes });
  render(
    <ThemeProvider>
      <SuperAdminApp />
    </ThemeProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Your account' }));
  return api;
}

const details = () => screen.getByRole('form', { name: 'Your details' });
const passwordForm = () => screen.getByRole('form', { name: 'Change password' });

beforeEach(() => {
  localStorage.clear();
  fakeDeviceTheme('light');
});

describe('a super-admin manages their own account (FR-019, FR-022 to FR-024)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('own details', () => {
    it('starts with the current details, saves changes and updates the header (US1-11)', async () => {
      const saved = { ...ada, firstName: 'Augusta' };
      const api = await openAccount({ [`PUT ${PROFILE}`]: [{ status: 200, body: saved }] });
      const form = details();
      expect(within(form).getByLabelText('Email')).toHaveValue('ada@example.com');

      fireEvent.change(within(form).getByLabelText('First name'), {
        target: { value: 'Augusta' },
      });
      fireEvent.click(within(form).getByRole('button', { name: 'Save details' }));

      expect(await within(form).findByRole('status')).toHaveTextContent('Your details are saved.');
      expect(screen.getByText(/Signed in as Augusta Lovelace/)).toBeVisible();
      expect(api.calls).toContainEqual({ route: `PUT ${PROFILE}`, body: saved });
    });

    it("shows the message when the email is another super-admin's (US1-12)", async () => {
      await openAccount({
        [`PUT ${PROFILE}`]: [apiError(409, 'email_taken', 'Another super-admin uses that email.')],
      });
      fireEvent.click(within(details()).getByRole('button', { name: 'Save details' }));
      expect(await within(details()).findByRole('alert')).toHaveTextContent(
        'Another super-admin uses that email.',
      );
      expect(screen.getByText(/Signed in as Ada Lovelace/)).toBeVisible();
    });

    it('shows field messages', async () => {
      await openAccount({
        [`PUT ${PROFILE}`]: [
          apiError(400, 'validation_failed', 'Check the highlighted details.', {
            firstName: 'Enter a first name of 1 to 100 characters.',
          }),
        ],
      });
      fireEvent.click(within(details()).getByRole('button', { name: 'Save details' }));
      await within(details()).findByRole('alert');
      expect(within(details()).getByLabelText('First name')).toHaveAccessibleDescription(
        'Enter a first name of 1 to 100 characters.',
      );
    });
  });

  describe('own password', () => {
    const fill = (current: string, next: string) => {
      const form = passwordForm();
      fireEvent.change(within(form).getByLabelText('Current password'), {
        target: { value: current },
      });
      fireEvent.change(within(form).getByLabelText('New password'), { target: { value: next } });
      fireEvent.click(within(form).getByRole('button', { name: 'Change password' }));
    };

    it('changes it, says other devices are signed out, and clears the fields (US1-13)', async () => {
      const api = await openAccount({ [`POST ${PASSWORD}`]: [{ status: 204 }] });
      fill('Old-Password-1', 'Brand-New-Pass-7');
      expect(await within(passwordForm()).findByRole('status')).toHaveTextContent(
        /changed.*other devices/,
      );
      expect(within(passwordForm()).getByLabelText('Current password')).toHaveValue('');
      expect(within(passwordForm()).getByLabelText('New password')).toHaveValue('');
      expect(api.calls).toContainEqual({
        route: `POST ${PASSWORD}`,
        body: { currentPassword: 'Old-Password-1', newPassword: 'Brand-New-Pass-7' },
      });
    });

    it('shows the rules under the new password, and a show toggle on both fields (FR-022)', async () => {
      await openAccount({});
      const form = passwordForm();
      expect(within(form).getByLabelText('New password')).toHaveAccessibleDescription(
        /12 to 128 characters/,
      );
      expect(within(form).getAllByRole('button', { name: 'Show password' })).toHaveLength(2);
    });

    it.each([
      [
        'a wrong current password',
        apiError(400, 'validation_failed', 'Check the highlighted details.', {
          currentPassword: "That isn't your current password.",
        }),
        'Current password',
      ],
      [
        'a new password that breaks the rules',
        apiError(400, 'validation_failed', 'Check the highlighted details.', {
          newPassword: 'Use 12 to 128 characters, with an uppercase letter.',
        }),
        'New password',
      ],
    ])(
      'shows the message for %s, and keeps what was typed (US1-14)',
      async (_case, answer, field) => {
        await openAccount({ [`POST ${PASSWORD}`]: [answer] });
        fill('Old-Password-1', 'weak');
        await within(passwordForm()).findByRole('alert');
        const input = within(passwordForm()).getByLabelText(field);
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(within(passwordForm()).getByLabelText('New password')).toHaveValue('weak');
      },
    );

    it('shows the block message after too many wrong passwords', async () => {
      await openAccount({
        [`POST ${PASSWORD}`]: [
          apiError(429, 'too_many_attempts', 'Too many failed attempts. Try again in 15 minutes.'),
        ],
      });
      fill('Old-Password-1', 'Brand-New-Pass-7');
      expect(await within(passwordForm()).findByRole('alert')).toHaveTextContent(
        'Try again in 15 minutes',
      );
    });
  });

  it('goes back to the super-admin home', async () => {
    await openAccount({});
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('form', { name: 'Your details' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Your account' })).toBeVisible();
  });
});

describe('choosing light or dark (US1-16, FR-026)', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const shown = () =>
    document.querySelector('.radix-themes')?.classList.contains('dark') ? 'dark' : 'light';
  const option = (name: string) =>
    within(screen.getByRole('radiogroup', { name: 'Theme' })).getByRole('radio', { name });

  it('offers Light, Dark and Match device, with Match device chosen at first', async () => {
    await openAccount({});
    expect(option('Match device')).toHaveAttribute('aria-checked', 'true');
    expect(option('Light')).toHaveAttribute('aria-checked', 'false');
    expect(option('Dark')).toHaveAttribute('aria-checked', 'false');
  });

  it('switches every page at once, and keeps the choice in this browser', async () => {
    await openAccount({});
    fireEvent.click(option('Dark'));
    expect(shown()).toBe('dark');
    expect(option('Dark')).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('nc-theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(shown()).toBe('dark');
  });

  it('shows a kept choice', async () => {
    localStorage.setItem('nc-theme', 'light');
    await openAccount({});
    expect(option('Light')).toHaveAttribute('aria-checked', 'true');
  });
});
