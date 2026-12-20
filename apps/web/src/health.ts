import type { Health } from '@nc/contracts';

export type ServiceStatus = 'working' | 'database-unavailable' | 'api-unavailable';

const isHealth = (body: unknown): body is Health =>
  typeof body === 'object' &&
  body !== null &&
  'database' in body &&
  (body.database === 'ok' || body.database === 'unavailable');

/** Never rejects: no answer, or an answer that isn't a health report, means the API is down. */
export async function checkHealth(): Promise<ServiceStatus> {
  try {
    const response = await fetch('/api/v1/health', { signal: AbortSignal.timeout(10_000) });
    const body: unknown = await response.json();
    if (!isHealth(body)) return 'api-unavailable';
    return body.database === 'ok' ? 'working' : 'database-unavailable';
  } catch {
    return 'api-unavailable';
  }
}
