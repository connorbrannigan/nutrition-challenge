import type {
  ApiError,
  Gym,
  GymList,
  NewGym,
  PasswordChange,
  SignIn,
  SuperAdmin,
} from '@nc/contracts';

// A small typed wrapper over fetch for the super-admin operations (research.md R12).

export type Failure = ApiError['error'];
export type Result<T> = { ok: true; body: T } | { ok: false; status: number; error: Failure };

const unreachable: Failure = {
  code: 'unavailable',
  message: "The service can't be reached. Check your connection and try again.",
};

const isError = (body: unknown): body is ApiError =>
  typeof body === 'object' && body !== null && 'error' in body;

/** Never rejects: no answer, or an answer that isn't the API's, becomes an "unavailable" failure. */
async function call<T>(method: string, path: string, body?: unknown): Promise<Result<T>> {
  try {
    const response = await fetch(`/api/v1${path}`, {
      method,
      ...(body !== undefined && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 204) return { ok: true, body: undefined as T };
    const json: unknown = await response.json();
    if (response.ok) return { ok: true, body: json as T };
    return { ok: false, status: response.status, error: isError(json) ? json.error : unreachable };
  } catch {
    return { ok: false, status: 0, error: unreachable };
  }
}

export interface GymQuery {
  status: 'active' | 'removed';
  page: number;
  /** Open the page holding this gym instead. */
  gymId?: string;
}

export const api = {
  currentSuperAdmin: () => call<SuperAdmin>('GET', '/super-admin/session'),
  signIn: (details: SignIn) => call<SuperAdmin>('POST', '/super-admin/session', details),
  signOut: () => call<undefined>('DELETE', '/super-admin/session'),
  updateProfile: (profile: SuperAdmin) => call<SuperAdmin>('PUT', '/super-admin/profile', profile),
  changePassword: (change: PasswordChange) =>
    call<undefined>('POST', '/super-admin/password', change),
  listGyms: ({ status, page, gymId }: GymQuery) =>
    call<GymList>(
      'GET',
      `/super-admin/gyms?status=${status}&page=${page}${gymId ? `&gymId=${gymId}` : ''}`,
    ),
  addGym: (gym: NewGym) => call<Gym>('POST', '/super-admin/gyms', gym),
  removeGym: (id: string) => call<Gym>('POST', `/super-admin/gyms/${id}/remove`),
  restoreGym: (id: string) => call<Gym>('POST', `/super-admin/gyms/${id}/restore`),
};
