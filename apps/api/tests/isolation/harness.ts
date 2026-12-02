import type { TestApp } from '../support/app';
import type { Factories } from '../support/factories';

// SC-005 / FR-002: for any gym-scoped operation, an admin of a different gym gets 404
// NOT_FOUND and no data, exactly as if the gym did not exist.

export interface GymScopedOperation {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Builds the URL for gym A, given ids created by setup(). */
  url(ids: { gymId: string } & Record<string, string>): string;
  payload?: object;
  /** Creates gym-A data the operation targets (e.g. a member or an invitation). */
  setup?(gymId: string): Promise<Record<string, string>>;
}

export async function expectIsolated(
  api: TestApp,
  f: Factories,
  op: GymScopedOperation,
): Promise<void> {
  const gymA = await f.gym();
  const extraIds = (await op.setup?.(gymA.id)) ?? {};
  const outsider = await f.member((await f.gym()).id, 'admin');
  const { token } = await f.session(outsider.id);

  const res = await api.request({
    method: op.method,
    url: op.url({ gymId: gymA.id, ...extraIds }),
    payload: op.payload,
    token,
  });

  expect({ status: res.statusCode, body: res.json() }).toEqual({
    status: 404,
    body: { code: 'NOT_FOUND', message: expect.any(String) },
  });
}
