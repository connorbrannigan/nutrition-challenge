import { Button as RadixButton } from '@radix-ui/themes';
import type { ComponentPropsWithRef } from 'react';

interface ButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'color'> {
  variant?: 'primary' | 'secondary';
}

/** The app's one button, on Radix Themes; size 3 suits thumbs (shared component set, Constitution VI). */
export function Button({ variant = 'primary', type = 'button', ...props }: ButtonProps) {
  return (
    <RadixButton
      type={type}
      size="3"
      variant={variant === 'primary' ? 'solid' : 'soft'}
      {...props}
    />
  );
}
