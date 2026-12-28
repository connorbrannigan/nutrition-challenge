import { Button as RadixButton, Flex, Text, TextField } from '@radix-ui/themes';
import { useId, useState } from 'react';

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
  /** Guidance shown under the field, such as the password rules. */
  hint?: string;
  /** Shown under the field and announced with it. */
  error?: string;
}

/**
 * A labelled text input with its hint and error (shared component set, Constitution VI).
 * Password fields get a Show/Hide button and start hidden (FR-022).
 */
export function Field({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  hint,
  error,
}: FieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [hint && `${id}-hint`, error !== undefined && `${id}-error`]
    .filter(Boolean)
    .join(' ');

  return (
    <Flex direction="column" gap="1">
      <Text as="label" htmlFor={id} size="2" weight="bold">
        {label}
      </Text>
      <TextField.Root
        id={id}
        size="3"
        type={isPassword && shown ? 'text' : type}
        value={value}
        autoComplete={autoComplete}
        color={error !== undefined ? 'red' : undefined}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy || undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        {isPassword && (
          <TextField.Slot side="right">
            <RadixButton
              type="button"
              size="2"
              variant="ghost"
              aria-label={`${shown ? 'Hide' : 'Show'} password`}
              aria-pressed={shown}
              onClick={() => setShown(!shown)}
            >
              {shown ? 'Hide' : 'Show'}
            </RadixButton>
          </TextField.Slot>
        )}
      </TextField.Root>
      {hint && (
        <Text as="p" id={`${id}-hint`} size="1" color="gray">
          {hint}
        </Text>
      )}
      {error !== undefined && (
        <Text as="p" id={`${id}-error`} size="2" color="red">
          {error}
        </Text>
      )}
    </Flex>
  );
}
