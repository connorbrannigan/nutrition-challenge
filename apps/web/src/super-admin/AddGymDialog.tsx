import type { Gym } from '@nc/contracts';
import { Dialog, Flex } from '@radix-ui/themes';
import { type FormEvent, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { Notice } from '../components/Notice.tsx';

/** The form inside the window; it starts empty each time the window opens. */
function AddGymForm({ onAdded }: { onAdded: (gym: Gym) => void }) {
  const [name, setName] = useState('');
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api.addGym({ name });
    setBusy(false);
    if (result.ok) onAdded(result.body);
    else setFailure(result.error);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Flex direction="column" gap="3">
        {failure && <Notice tone="error">{failure.message}</Notice>}
        <Field label="Gym name" value={name} onChange={setName} error={failure?.fields?.name} />
        <Flex gap="3" justify="end">
          <Dialog.Close>
            <Button variant="secondary">Cancel</Button>
          </Dialog.Close>
          <Button type="submit" disabled={busy}>
            Save
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}

/**
 * The Add gym button and its window (FR-015, research.md R12, R17). Radix traps focus inside,
 * closes on Escape or Cancel, and returns focus to the button. A refusal keeps it open.
 */
export function AddGymDialog({ onAdded }: { onAdded: (gym: Gym) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger>
        <Button>Add gym</Button>
      </Dialog.Trigger>
      <Dialog.Content maxWidth="28rem" aria-modal="true" aria-describedby={undefined}>
        <Dialog.Title>Add a gym</Dialog.Title>
        <AddGymForm
          onAdded={(gym) => {
            setOpen(false);
            onAdded(gym);
          }}
        />
      </Dialog.Content>
    </Dialog.Root>
  );
}
