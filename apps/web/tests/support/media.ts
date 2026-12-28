/** A fake device light/dark setting for `prefers-color-scheme`; jsdom has no matchMedia. */
export function fakeDeviceTheme(initial: 'light' | 'dark') {
  let dark = initial === 'dark';
  const listeners = new Set<(event: { matches: boolean }) => void>();
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes('dark') ? dark : !dark;
    },
    media: query,
    addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: { matches: boolean }) => void) =>
      listeners.delete(listener),
  })) as unknown as typeof window.matchMedia;
  return {
    /** The device switches; pages following it should too. */
    set(theme: 'light' | 'dark') {
      dark = theme === 'dark';
      for (const listener of listeners) listener({ matches: dark });
    },
  };
}
