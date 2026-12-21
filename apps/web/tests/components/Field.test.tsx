import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

import { Field } from '../../src/components/Field.tsx';

function PasswordField({ hint }: { hint?: string }) {
  const [value, setValue] = useState('');
  return <Field label="Password" type="password" value={value} onChange={setValue} hint={hint} />;
}

describe('showing a typed password (FR-022)', () => {
  it('starts hidden, and Show and Hide switch it', () => {
    render(<PasswordField />);
    const input = screen.getByLabelText('Password');
    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(input).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(input).toHaveAttribute('type', 'text');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveTextContent('Hide');

    fireEvent.click(toggle);
    expect(input).toHaveAttribute('type', 'password');
    expect(toggle).toHaveTextContent('Show');
  });

  it('keeps what was typed while switching', () => {
    render(<PasswordField />);
    const input = screen.getByLabelText('Password');
    fireEvent.change(input, { target: { value: 'Correct-Horse-42' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveValue('Correct-Horse-42');
  });

  it('offers no toggle on other fields', () => {
    render(<Field label="Email" type="email" value="" onChange={() => undefined} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('describes the field with its hint', () => {
    render(<PasswordField hint="Use 12 to 128 characters." />);
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'Use 12 to 128 characters.',
    );
  });
});
