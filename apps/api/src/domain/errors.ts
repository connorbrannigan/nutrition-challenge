import type { ApiError } from '@nc/contracts';

export type ErrorCode = ApiError['error']['code'];

const statuses: Record<ErrorCode, number> = {
  validation_failed: 400,
  sign_in_failed: 401,
  not_signed_in: 401,
  gym_not_found: 404,
  email_taken: 409,
  gym_name_taken: 409,
  gym_name_taken_by_removed_gym: 409,
  gym_already_removed: 409,
  gym_already_active: 409,
  too_many_attempts: 429,
  internal: 500,
  unavailable: 503,
};

export interface DomainErrorDetails {
  /** A message per field, for validation_failed. */
  fields?: Record<string, string>;
  retryAfterSeconds?: number;
}

/** An expected failure that the caller can act on. Messages never contain submitted values. */
export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: DomainErrorDetails;

  constructor(code: ErrorCode, message: string, details: DomainErrorDetails = {}) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = statuses[code];
    this.details = details;
  }
}
