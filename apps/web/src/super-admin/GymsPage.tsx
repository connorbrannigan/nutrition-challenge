import type { Gym } from '@nc/contracts';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { Notice } from '../components/Notice.tsx';

type Gyms = { active: Gym[]; removed: Gym[] };
type Listing =
  { kind: 'loading' } | { kind: 'failed'; failure: Failure } | ({ kind: 'ready' } & Gyms);
type Outcome = { ok: true; message: string } | { ok: false; failure: Failure } | undefined;

const byName = (a: Gym, b: Gym) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** Removing asks first, naming the gym (FR-017). */
function RemoveConfirmation({
  gym,
  onConfirm,
  onCancel,
}: {
  gym: Gym;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const questionId = useId();
  return (
    <div role="group" aria-labelledby={questionId} className="confirm">
      <p id={questionId}>Remove {gym.name}?</p>
      <p className="field-hint">
        It leaves the gym list. Nothing in it is deleted, and you can restore it.
      </p>
      <div className="actions">
        <Button autoFocus onClick={onConfirm}>
          Yes, remove
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function ActiveGym({ gym, onRemove }: { gym: Gym; onRemove: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="gym">
      <span className="gym-name">{gym.name}</span>
      <span className="gym-date">
        Added <time dateTime={gym.createdAt}>{formatDate(gym.createdAt)}</time>
      </span>
      {confirming ? (
        <RemoveConfirmation gym={gym} onConfirm={onRemove} onCancel={() => setConfirming(false)} />
      ) : (
        <Button
          variant="secondary"
          aria-label={`Remove ${gym.name}`}
          onClick={() => setConfirming(true)}
        >
          Remove
        </Button>
      )}
    </li>
  );
}

function RemovedGym({ gym, onRestore }: { gym: Gym; onRestore: () => void }) {
  return (
    <li className="gym">
      <span className="gym-name">{gym.name}</span>
      <span className="gym-date">
        Removed <time dateTime={gym.removedAt ?? ''}>{formatDate(gym.removedAt ?? '')}</time>
      </span>
      <Button variant="secondary" aria-label={`Restore ${gym.name}`} onClick={onRestore}>
        Restore
      </Button>
    </li>
  );
}

function AddGymForm({ onAdded }: { onAdded: (gym: Gym) => void }) {
  const headingId = useId();
  const [name, setName] = useState('');
  const [outcome, setOutcome] = useState<Outcome>();
  const [busy, setBusy] = useState(false);
  const failure = outcome?.ok === false ? outcome.failure : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api.addGym({ name });
    setBusy(false);
    if (result.ok) {
      setName('');
      setOutcome({ ok: true, message: `${result.body.name} added.` });
      onAdded(result.body);
    } else {
      setOutcome({ ok: false, failure: result.error });
    }
  }

  return (
    <form aria-labelledby={headingId} onSubmit={submit} noValidate>
      <h2 id={headingId}>Add a gym</h2>
      {outcome?.ok && <Notice tone="info">{outcome.message}</Notice>}
      {failure && <Notice tone="error">{failure.message}</Notice>}
      <Field label="Gym name" value={name} onChange={setName} error={failure?.fields?.name} />
      <Button type="submit" disabled={busy}>
        Add gym
      </Button>
    </form>
  );
}

/** Active gyms by name, adding one, and removing and restoring (FR-014 to FR-017). */
export function GymsPage() {
  const activeId = useId();
  const removedId = useId();
  const [listing, setListing] = useState<Listing>({ kind: 'loading' });
  const [outcome, setOutcome] = useState<Outcome>();

  const load = useCallback(async () => {
    const [active, removed] = await Promise.all([api.listGyms('active'), api.listGyms('removed')]);
    if (!active.ok) setListing({ kind: 'failed', failure: active.error });
    else if (!removed.ok) setListing({ kind: 'failed', failure: removed.error });
    else setListing({ kind: 'ready', active: active.body.gyms, removed: removed.body.gyms });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = (change: (gyms: Gyms) => Gyms) =>
    setListing((current) => {
      if (current.kind !== 'ready') return current;
      const next = change(current);
      return {
        kind: 'ready',
        active: next.active.sort(byName),
        removed: next.removed.sort(byName),
      };
    });

  async function changeState(gym: Gym, action: 'remove' | 'restore') {
    const result = await (action === 'remove' ? api.removeGym(gym.id) : api.restoreGym(gym.id));
    if (!result.ok) {
      // Someone else may have changed it first: show what's true now (US3-5).
      setOutcome({ ok: false, failure: result.error });
      await load();
      return;
    }
    const changed = result.body;
    const others = (gyms: Gym[]) => gyms.filter((each) => each.id !== changed.id);
    update(({ active, removed }) =>
      action === 'remove'
        ? { active: others(active), removed: [...others(removed), changed] }
        : { active: [...others(active), changed], removed: others(removed) },
    );
    setOutcome({
      ok: true,
      message: `${changed.name} ${action === 'remove' ? 'removed' : 'restored'}.`,
    });
  }

  if (listing.kind === 'loading') return <p>Loading gyms…</p>;
  if (listing.kind === 'failed') {
    return (
      <>
        <Notice tone="error">{listing.failure.message}</Notice>
        <Button
          onClick={() => {
            setListing({ kind: 'loading' });
            void load();
          }}
        >
          Try again
        </Button>
      </>
    );
  }

  return (
    <>
      <section aria-labelledby={activeId}>
        <h2 id={activeId}>Gyms</h2>
        {outcome?.ok && <Notice tone="info">{outcome.message}</Notice>}
        {outcome?.ok === false && <Notice tone="error">{outcome.failure.message}</Notice>}
        {listing.active.length === 0 ? (
          <p>No gyms yet. Add the first one below.</p>
        ) : (
          <ul className="gyms" aria-labelledby={activeId}>
            {listing.active.map((gym) => (
              <ActiveGym key={gym.id} gym={gym} onRemove={() => void changeState(gym, 'remove')} />
            ))}
          </ul>
        )}
      </section>
      <AddGymForm
        onAdded={(gym) => update(({ active, removed }) => ({ active: [...active, gym], removed }))}
      />
      <section aria-labelledby={removedId}>
        <h2 id={removedId}>Removed gyms</h2>
        {listing.removed.length === 0 ? (
          <p>No removed gyms.</p>
        ) : (
          <ul className="gyms" aria-labelledby={removedId}>
            {listing.removed.map((gym) => (
              <RemovedGym
                key={gym.id}
                gym={gym}
                onRestore={() => void changeState(gym, 'restore')}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
