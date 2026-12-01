import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';

import { AuthProvider } from '../../src/auth/AuthProvider';

/** Renders inside a router (at `route`) and the AuthProvider, like the real app. */
export function renderApp(ui: ReactElement, { route = '/' } = {}): RenderResult {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  );
}
