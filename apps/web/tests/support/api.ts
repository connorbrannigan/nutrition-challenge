/** An answer from the fake API: a status and a JSON body, or a network failure. */
export type FakeAnswer = { status: number; body?: unknown } | 'network-error';

export interface FakeApi {
  /** Requests made, as "METHOD /path" with their JSON bodies. */
  calls: { route: string; body: unknown }[];
}

/**
 * Replaces fetch with answers by "METHOD /path". Each route's answers are used in order, the last
 * one repeating. An unlisted route fails the test.
 */
export function fakeApi(routes: Record<string, FakeAnswer[]>): FakeApi {
  const calls: FakeApi['calls'] = [];
  const used: Record<string, number> = {};
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const route = `${init?.method ?? 'GET'} ${String(input)}`;
    calls.push({
      route,
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    const answers = routes[route];
    if (!answers) throw new Error(`Unexpected request: ${route}`);
    const index = Math.min(used[route] ?? 0, answers.length - 1);
    used[route] = index + 1;
    const answer = answers[index] as FakeAnswer;
    if (answer === 'network-error') throw new TypeError('Failed to fetch');
    return {
      ok: answer.status < 400,
      status: answer.status,
      json: async () => answer.body,
    } as Response;
  }) as typeof fetch;
  return { calls };
}

export const apiError = (status: number, code: string, message: string, fields?: object) => ({
  status,
  body: { error: { code, message, ...(fields && { fields }) } },
});

export const ada = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' };
