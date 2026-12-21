import type { ReactNode } from 'react';

/** A message box: errors are announced at once, other notices politely. */
export function Notice({ tone, children }: { tone: 'error' | 'info'; children: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`notice ${tone}`}>
      {children}
    </div>
  );
}
