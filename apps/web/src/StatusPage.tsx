import { useEffect, useState } from 'react';

import { checkHealth, type ServiceStatus } from './health.ts';

const messages: Record<ServiceStatus | 'checking', string> = {
  checking: 'Checking the service…',
  working: 'The API and database are working.',
  'database-unavailable': 'The API is working, but the database is unavailable. Try again soon.',
  'api-unavailable': 'The API is unavailable. Try again soon.',
};

export function StatusPage() {
  const [status, setStatus] = useState<ServiceStatus | 'checking'>('checking');

  useEffect(() => {
    void checkHealth().then(setStatus);
  }, []);

  return (
    <main>
      <h1>Nutrition Challenge</h1>
      <p role="status" className={`status ${status}`}>
        {messages[status]}
      </p>
    </main>
  );
}
