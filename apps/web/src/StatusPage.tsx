import { useEffect, useState } from 'react';
import { Callout, Heading } from '@radix-ui/themes';

import { checkHealth, type ServiceStatus } from './health.ts';

const messages: Record<ServiceStatus | 'checking', string> = {
  checking: 'Checking the service…',
  working: 'The API and database are working.',
  'database-unavailable': 'The API is working, but the database is unavailable. Try again soon.',
  'api-unavailable': 'The API is unavailable. Try again soon.',
};

const colors = {
  checking: 'gray',
  working: 'green',
  'database-unavailable': 'red',
  'api-unavailable': 'red',
} as const;

export function StatusPage() {
  const [status, setStatus] = useState<ServiceStatus | 'checking'>('checking');

  useEffect(() => {
    void checkHealth().then(setStatus);
  }, []);

  return (
    <main>
      <Heading as="h1" size="6">
        Nutrition Challenge
      </Heading>
      <Callout.Root role="status" color={colors[status]}>
        <Callout.Text>{messages[status]}</Callout.Text>
      </Callout.Root>
    </main>
  );
}
