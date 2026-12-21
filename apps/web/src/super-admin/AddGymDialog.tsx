import type { Gym } from '@nc/contracts';
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { Notice } from '../components/Notice.tsx';

/**
 * The Add gym window (FR-015, research.md R12). Our own, not <dialog>, which jsdom can't open.
 * A refusal keeps it open with what was typed.
 */
export function AddGymDialog({
  onAdded,
  onClose,
}: {
  onAdded: (gym: Gym) => void;
  onClose: () => void;
}) {
  const headingId = useId();
  const windowRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState('');
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    windowRef.current?.querySelector('input')?.focus();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api.addGym({ name });
    setBusy(false);
    if (result.ok) onAdded(result.body);
    else setFailure(result.error);
  }

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
  };

  return (
    <div className="dialog-backdrop">
      <div
        ref={windowRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="dialog"
        onKeyDown={closeOnEscape}
      >
        <form onSubmit={submit} noValidate>
          <h2 id={headingId}>Add a gym</h2>
          {failure && <Notice tone="error">{failure.message}</Notice>}
          <Field label="Gym name" value={name} onChange={setName} error={failure?.fields?.name} />
          <div className="actions">
            <Button type="submit" disabled={busy}>
              Save
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
