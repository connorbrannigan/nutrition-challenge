import { Callout } from '@radix-ui/themes';
import type { ReactNode } from 'react';

/** A message box: errors are announced at once, other notices politely. */
export function Notice({ tone, children }: { tone: 'error' | 'info'; children: ReactNode }) {
  return (
    <Callout.Root
      role={tone === 'error' ? 'alert' : 'status'}
      color={tone === 'error' ? 'red' : 'green'}
    >
      <Callout.Text>{children}</Callout.Text>
    </Callout.Root>
  );
}
