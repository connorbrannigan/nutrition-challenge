import { act, fireEvent, render, screen } from '@testing-library/react';

import { ThemeProvider, useThemeChoice } from '../src/theme.tsx';
import { fakeDeviceTheme } from './support/media.ts';

function Chooser() {
  const { choice, setChoice } = useThemeChoice();
  return (
    <>
      <p>choice: {choice}</p>
      {(['light', 'dark', 'device'] as const).map((each) => (
        <button key={each} onClick={() => setChoice(each)}>
          {each}
        </button>
      ))}
    </>
  );
}

const shown = () =>
  document.querySelector('.radix-themes')?.classList.contains('dark') ? 'dark' : 'light';

function show() {
  render(
    <ThemeProvider>
      <Chooser />
    </ThemeProvider>,
  );
}

describe('light and dark (FR-026, R17)', () => {
  beforeEach(() => localStorage.clear());

  it.each(['light', 'dark'] as const)('follows a %s device until a choice is made', (device) => {
    fakeDeviceTheme(device);
    show();
    expect(shown()).toBe(device);
    expect(screen.getByText('choice: device')).toBeVisible();
  });

  it('changes when the device does', () => {
    const device = fakeDeviceTheme('light');
    show();
    act(() => device.set('dark'));
    expect(shown()).toBe('dark');
  });

  it('keeps a choice over the device, in this browser', () => {
    const device = fakeDeviceTheme('light');
    show();
    fireEvent.click(screen.getByRole('button', { name: 'dark' }));
    expect(shown()).toBe('dark');
    expect(localStorage.getItem('nc-theme')).toBe('dark');
    act(() => device.set('light'));
    expect(shown()).toBe('dark');
  });

  it('starts with the kept choice', () => {
    fakeDeviceTheme('dark');
    localStorage.setItem('nc-theme', 'light');
    show();
    expect(shown()).toBe('light');
    expect(screen.getByText('choice: light')).toBeVisible();
  });

  it('forgets the choice for Match device', () => {
    fakeDeviceTheme('dark');
    localStorage.setItem('nc-theme', 'light');
    show();
    fireEvent.click(screen.getByRole('button', { name: 'device' }));
    expect(shown()).toBe('dark');
    expect(localStorage.getItem('nc-theme')).toBeNull();
  });

  it('ignores a kept value it does not know', () => {
    fakeDeviceTheme('dark');
    localStorage.setItem('nc-theme', 'purple');
    show();
    expect(shown()).toBe('dark');
    expect(screen.getByText('choice: device')).toBeVisible();
  });
});
