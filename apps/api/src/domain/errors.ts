// Domain errors. The HTTP layer maps each to a status code and the contract's Error schema.

export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Does not exist, or the caller may not know it exists (FR-002). */
export class NotFoundError extends DomainError {
  constructor(message = 'Not found.') {
    super('NOT_FOUND', message);
  }
}

export class ConflictError extends DomainError {}

export class ValidationError extends DomainError {
  constructor(
    readonly fieldErrors: Record<string, string>,
    message = 'Some fields are not valid.',
  ) {
    super('VALIDATION_FAILED', message);
  }
}

export class UnauthenticatedError extends DomainError {
  constructor(message = 'Please sign in.') {
    super('UNAUTHENTICATED', message);
  }
}

/** Signed in, but the wrong kind of account (orchestrator-only operations). */
export class ForbiddenError extends DomainError {
  constructor(message = 'You do not have access to this.') {
    super('FORBIDDEN', message);
  }
}

/** A wrong password re-entered to confirm a sensitive action. */
export class WrongPasswordError extends DomainError {
  constructor() {
    super('WRONG_PASSWORD', 'The password is not correct.');
  }
}

export class RateLimitedError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super('RATE_LIMITED', 'Too many attempts. Please try again later.');
  }
}

/** The email could not be sent; nothing was saved (research R11). */
export class EmailFailedError extends DomainError {
  constructor() {
    super('EMAIL_FAILED', 'The email could not be sent. Please try again.');
  }
}
