import type { Gym, GymList } from '@nc/contracts';
import { Badge, Button as RadixButton, Card, Flex, Heading, Table, Text } from '@radix-ui/themes';
import { useCallback, useEffect, useId, useState } from 'react';

import { api, type Failure, type GymQuery } from '../api.ts';
import { Button } from '../components/Button.tsx';
import { Notice } from '../components/Notice.tsx';
import { AddGymDialog } from './AddGymDialog.tsx';

type Status = GymQuery['status'];
type Listing =
  | { kind: 'loading' }
  | { kind: 'failed'; failure: Failure }
  | { kind: 'ready'; list: GymList; status: Status };
type Message = { tone: 'info' | 'error'; text: string } | undefined;

const SUCCESS_MS = 5000; // FR-025

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** The question shown over the gym's row before removing it (FR-017). */
function RemoveQuestion({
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
    <div role="group" aria-labelledby={questionId} className="row-overlay">
      <Text as="p" id={questionId} weight="bold">
        Remove {gym.name}?
      </Text>
      <Flex gap="2">
        <Button autoFocus onClick={onConfirm}>
          Yes, remove
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </Flex>
    </div>
  );
}

function GymRow({ gym, onChange }: { gym: Gym; onChange: () => void }) {
  const [asking, setAsking] = useState(false);
  const isRemoved = gym.removedAt !== null;
  const date = gym.removedAt ?? gym.createdAt;
  return (
    <Table.Row>
      {/* While asking, one cell spans the row, so the question covers all of it. */}
      <Table.Cell className="gym-cell" colSpan={asking ? 2 : undefined}>
        <Text as="div" weight="bold" className="gym-name">
          {gym.name}
        </Text>
        <Text as="div" size="2" color="gray" className="gym-date">
          {isRemoved ? 'Removed' : 'Added'} <time dateTime={date}>{formatDate(date)}</time>
        </Text>
        {asking && (
          <RemoveQuestion
            gym={gym}
            onConfirm={() => {
              setAsking(false);
              onChange();
            }}
            onCancel={() => setAsking(false)}
          />
        )}
      </Table.Cell>
      {!asking && (
        <Table.Cell className="gym-actions" justify="end">
          {isRemoved ? (
            <Button variant="secondary" aria-label={`Restore ${gym.name}`} onClick={onChange}>
              Restore
            </Button>
          ) : (
            <Button
              variant="secondary"
              aria-label={`Remove ${gym.name}`}
              onClick={() => setAsking(true)}
            >
              Remove
            </Button>
          )}
        </Table.Cell>
      )}
    </Table.Row>
  );
}

function Pages({
  list,
  status,
  onPage,
}: {
  list: GymList;
  status: Status;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(list.counts[status] / list.pageSize));
  if (pages === 1) return null;
  return (
    <nav aria-label="Pages" className="pages">
      <Button
        variant="secondary"
        aria-label="Previous page"
        disabled={list.page === 1}
        onClick={() => onPage(list.page - 1)}
      >
        Previous
      </Button>
      <Text size="2" color="gray">
        Page {list.page} of {pages}
      </Text>
      <Button
        variant="secondary"
        aria-label="Next page"
        disabled={list.page >= pages}
        onClick={() => onPage(list.page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}

/** One table of gyms, active or removed, 25 a page, with adding, removing and restoring (FR-014 to FR-017). */
export function GymsPage() {
  const headingId = useId();
  const [query, setQuery] = useState<GymQuery>({ status: 'active', page: 1 });
  const [listing, setListing] = useState<Listing>({ kind: 'loading' });
  const [message, setMessage] = useState<Message>();

  const load = useCallback(async (next: GymQuery) => {
    setQuery(next);
    const result = await api.listGyms(next);
    setListing(
      result.ok
        ? { kind: 'ready', list: result.body, status: next.status }
        : { kind: 'failed', failure: result.error },
    );
  }, []);

  useEffect(() => {
    void load({ status: 'active', page: 1 });
  }, [load]);

  // Successes go after 5 seconds; refusals stay until the next action (FR-025).
  useEffect(() => {
    if (message?.tone !== 'info') return;
    const timer = setTimeout(() => setMessage(undefined), SUCCESS_MS);
    return () => clearTimeout(timer);
  }, [message]);

  // What's on screen, which can lag behind a query still loading.
  const shown = listing.kind === 'ready' ? listing : undefined;
  const page = shown?.list.page ?? query.page;

  async function changeState(gym: Gym) {
    const removing = gym.removedAt === null;
    const result = await (removing ? api.removeGym(gym.id) : api.restoreGym(gym.id));
    setMessage(
      result.ok
        ? { tone: 'info', text: `${gym.name} ${removing ? 'removed' : 'restored'}.` }
        : { tone: 'error', text: result.error.message },
    );
    // Refused or not, show what's true now (US3-5). A page past the end comes back as the last.
    await load({ status: shown?.status ?? query.status, page });
  }

  const caption = shown?.status === 'removed' ? 'Removed gyms' : 'Active gyms';

  return (
    <section aria-labelledby={headingId}>
      <Flex direction="column" gap="3">
        <Flex align="center" justify="between" gap="3">
          <Heading as="h2" id={headingId} size="5">
            Gyms
          </Heading>
          <AddGymDialog
            onAdded={(gym) => {
              setMessage({ tone: 'info', text: `${gym.name} added.` });
              void load({ status: 'active', page: 1, gymId: gym.id });
            }}
          />
        </Flex>
        {message && <Notice tone={message.tone}>{message.text}</Notice>}

        {listing.kind === 'loading' && <Text as="p">Loading gyms…</Text>}
        {listing.kind === 'failed' && (
          <>
            <Notice tone="error">{listing.failure.message}</Notice>
            <div>
              <Button onClick={() => void load(query)}>Try again</Button>
            </div>
          </>
        )}
        {shown && (
          <Card size="1" className="gym-table">
            {/* Counters switch the view, as on GitHub's pull request list (FR-016). */}
            <Flex gap="1" p="2" className="gym-table-head" role="group" aria-label="Show">
              {(['active', 'removed'] as const).map((status) => (
                <RadixButton
                  key={status}
                  type="button"
                  size="2"
                  variant={shown.status === status ? 'soft' : 'ghost'}
                  color="gray"
                  highContrast={shown.status === status}
                  aria-pressed={shown.status === status}
                  onClick={() => void load({ status, page: 1 })}
                >
                  {status === 'active' ? 'Active' : 'Removed'}{' '}
                  <Badge radius="full" color="gray">
                    {shown.list.counts[status]}
                  </Badge>
                </RadixButton>
              ))}
            </Flex>
            {shown.list.gyms.length === 0 ? (
              <Text as="p" color="gray" align="center" className="gym-table-empty">
                {shown.status === 'active'
                  ? 'No active gyms. Add the first one with Add gym.'
                  : 'No removed gyms.'}
              </Text>
            ) : (
              <Table.Root size="2">
                {/* Radix puts aria-label on a wrapper, so the caption names the table (R17). */}
                <caption className="visually-hidden">{caption}</caption>
                <Table.Body>
                  {shown.list.gyms.map((gym) => (
                    <GymRow key={gym.id} gym={gym} onChange={() => void changeState(gym)} />
                  ))}
                </Table.Body>
              </Table.Root>
            )}
            <Pages
              list={shown.list}
              status={shown.status}
              onPage={(next) => void load({ status: shown.status, page: next })}
            />
          </Card>
        )}
      </Flex>
    </section>
  );
}
