import {
  ConflictError,
  EmailFailedError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
  WrongPasswordError,
} from '../../../src/domain/errors';

// The codes are part of the API contract (the Error schema's `code`); clients rely on them.

it.each([
  [new NotFoundError(), 'NOT_FOUND', 'Not found.'],
  [new ConflictError('LAST_ADMIN', 'A gym needs an admin.'), 'LAST_ADMIN', 'A gym needs an admin.'],
  [new ValidationError({ name: 'Required.' }), 'VALIDATION_FAILED', 'Some fields are not valid.'],
  [new UnauthenticatedError(), 'UNAUTHENTICATED', 'Please sign in.'],
  [new ForbiddenError(), 'FORBIDDEN', 'You do not have access to this.'],
  [new WrongPasswordError(), 'WRONG_PASSWORD', 'The password is not correct.'],
  [new RateLimitedError(60), 'RATE_LIMITED', 'Too many attempts. Please try again later.'],
  [new EmailFailedError(), 'EMAIL_FAILED', 'The email could not be sent. Please try again.'],
])('%s has code %s', (error, code, message) => {
  expect(error).toMatchObject({ code, message, name: error.constructor.name });
});

it('keeps details callers need', () => {
  expect(new ValidationError({ email: 'Enter a valid email address.' }).fieldErrors).toEqual({
    email: 'Enter a valid email address.',
  });
  expect(new RateLimitedError(90).retryAfterSeconds).toBe(90);
  expect(new NotFoundError('No such gym.').message).toBe('No such gym.');
});
