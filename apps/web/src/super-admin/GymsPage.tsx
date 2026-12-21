import type { Gym } from '@nc/contracts';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';

import { api, type Failure } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { Notice } from '../components/Notice.tsx';

type Listing =
  { kind: 'loading' } | { kind: 'failed'; failure: Failure } | { kind: 'ready'; gyms: Gym[] };

const byName = (a: Gym, b: Gym) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

function GymItem({ gym }: { gym: Gym }) {
  return (
    <li className="gym">
      <span className="gym-name">{gym.name}</span>
      <span className="gym-added">
        Added{' '}
        <time dateTime={gym.createdAt}>
          {new Date(gym.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
        </time>
      </span>
    </li>
  );
}

function AddGymForm({ onAdded }: { onAdded: (gym: Gym) => void }) {
  const headingId = useId();
  const [name, setName] = useState('');
  const [added, setAdded] = useState<string>();
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api.addGym({ name });
    setBusy(false);
    if (result.ok) {
      setName('');
      setFailure(undefined);
      setAdded(result.body.name);
      onAdded(result.body);
    } else {
      setAdded(undefined);
      setFailure(result.error);
    }
  }

  return (
    <form aria-labelledby={headingId} onSubmit={submit} noValidate>
      <h2 id={headingId}>Add a gym</h2>
      {added && <Notice tone="info">{added} added.</Notice>}
      {failure && <Notice tone="error">{failure.message}</Notice>}
      <Field label="Gym name" value={name} onChange={setName} error={failure?.fields?.name} />
      <Button type="submit" disabled={busy}>
        Add gym
      </Button>
    </form>
  );
}

/** Active gyms by name, and adding one (FR-015, FR-016). */
export function GymsPage() {
  const headingId = useId();
  const [listing, setListing] = useState<Listing>({ kind: 'loading' });

  const load = useCallback(async () => {
    setListing({ kind: 'loading' });
    const result = await api.listGyms('active');
    setListing(
      result.ok
        ? { kind: 'ready', gyms: result.body.gyms }
        : { kind: 'failed', failure: result.error },
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = (gym: Gym) =>
    setListing((current) =>
      current.kind === 'ready'
        ? { kind: 'ready', gyms: [...current.gyms, gym].sort(byName) }
        : current,
    );

  return (
    <>
      <section aria-labelledby={headingId}>
        <h2 id={headingId}>Gyms</h2>
        {listing.kind === 'loading' && <p>Loading gyms…</p>}
        {listing.kind === 'failed' && (
          <>
            <Notice tone="error">{listing.failure.message}</Notice>
            <Button onClick={() => void load()}>Try again</Button>
          </>
        )}
        {listing.kind === 'ready' &&
          (listing.gyms.length === 0 ? (
            <p>No gyms yet. Add the first one below.</p>
          ) : (
            <ul className="gyms" aria-labelledby={headingId}>
              {listing.gyms.map((gym) => (
                <GymItem key={gym.id} gym={gym} />
              ))}
            </ul>
          ))}
      </section>
      <AddGymForm onAdded={add} />
    </>
  );
}
