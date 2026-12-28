import { Theme } from '@radix-ui/themes';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';

// Light, dark or the device's setting (FR-026, research.md R17). Kept in this browser until the
// profile can hold it; only `read` and `keep` change then.

export type ThemeChoice = 'light' | 'dark' | 'device';

const KEY = 'nc-theme';
const DARK = '(prefers-color-scheme: dark)';

function read(): ThemeChoice {
  const kept = localStorage.getItem(KEY);
  return kept === 'light' || kept === 'dark' ? kept : 'device';
}

function keep(choice: ThemeChoice) {
  if (choice === 'device') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
}

/** True while the device is set to dark, following changes. */
function useDeviceDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia(DARK).matches);
  useEffect(() => {
    const media = window.matchMedia(DARK);
    const update = (event: { matches: boolean }) => setDark(event.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return dark;
}

const ThemeChoiceContext = createContext<{
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}>({ choice: 'device', setChoice: () => undefined });

export const useThemeChoice = () => useContext(ThemeChoiceContext);

/** Radix Themes around the whole app, light or dark. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(read);
  const deviceDark = useDeviceDark();
  const dark = choice === 'dark' || (choice === 'device' && deviceDark);

  const choose = (next: ThemeChoice) => {
    keep(next);
    setChoice(next);
  };

  return (
    <ThemeChoiceContext.Provider value={{ choice, setChoice: choose }}>
      <Theme appearance={dark ? 'dark' : 'light'} accentColor="indigo" grayColor="slate">
        {children}
      </Theme>
    </ThemeChoiceContext.Provider>
  );
}
