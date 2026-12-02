import type { ApiError } from './client';

export interface FormErrors {
  /** A message about the whole form, or undefined. */
  form?: string;
  /** Messages per field, shown under each field. */
  fields: Record<string, string>;
}

/** Splits an API error into a form-level message and per-field messages. */
export function formErrorsFrom(error: ApiError | undefined): FormErrors {
  if (!error) return { form: 'Something went wrong. Please try again.', fields: {} };
  if (error.fieldErrors) return { fields: error.fieldErrors };
  return { form: error.message, fields: {} };
}

export const noErrors: FormErrors = { fields: {} };
