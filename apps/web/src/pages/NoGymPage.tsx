import { Notice, Page } from '../components';
import { AppHeader } from '../components/AppHeader';

/** US1-5: signed in, but not a member of any active gym. */
export function NoGymPage() {
  return (
    <Page title="No gym yet" header={<AppHeader />}>
      <Notice>
        You are not a member of any active gym. Ask your gym for an invitation or a join link.
      </Notice>
    </Page>
  );
}
