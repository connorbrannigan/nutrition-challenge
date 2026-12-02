import { useEffect, useState } from 'react';

import { api } from '../../api/client';
import { formErrorsFrom } from '../../api/errors';
import { Button, Card, FormError, Muted, Row, TextField } from '../../components';

/** The gym's join link: turn on, copy, replace, turn off (US3-11, FR-036). */
export function JoinLinkPanel({ gymId }: { gymId: string }) {
  const params = { path: { gymId } };
  const [active, setActive] = useState<boolean>();
  /** Shown only right after creating: the server keeps only a hash. */
  const [url, setUrl] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void api
      .GET('/v1/gyms/{gymId}/join-link', { params: { path: { gymId } } })
      .then(({ data }) => setActive(data?.active ?? false));
  }, [gymId]);

  async function create() {
    const { data, error } = await api.POST('/v1/gyms/{gymId}/join-link', { params });
    if (!data) return setError(formErrorsFrom(error).form);
    setError(undefined);
    setActive(true);
    setUrl(data.url);
    setCopied(false);
  }

  async function disable() {
    const { error, response } = await api.DELETE('/v1/gyms/{gymId}/join-link', { params });
    if (!response.ok) return setError(formErrorsFrom(error).form);
    setError(undefined);
    setActive(false);
    setUrl(undefined);
  }

  async function copy(link: string) {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  if (active === undefined) return null;
  return (
    <Card title="Join link">
      <Muted>
        {active
          ? 'People who open the join link can ask to join. You approve each request.'
          : 'The join link is off.'}
      </Muted>
      {url && (
        <>
          <TextField label="Join link" value={url} readOnly />
          <Button variant="secondary" onClick={() => void copy(url)}>
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </>
      )}
      {active && !url && (
        <Muted>
          For security the link is shown only once. Replace it to get a new one to share.
        </Muted>
      )}
      <Row>
        <Button onClick={() => void create()}>{active ? 'Replace link' : 'Turn on'}</Button>
        {active && (
          <Button variant="secondary" onClick={() => void disable()}>
            Turn off
          </Button>
        )}
      </Row>
      <FormError>{error}</FormError>
    </Card>
  );
}
