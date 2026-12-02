import { useNavigate } from 'react-router';

import { useAuth } from '../auth/AuthProvider';
import { Button, Page, Stack } from '../components';
import { AppHeader } from '../components/AppHeader';

/** FR-020: several gyms and no last-used one, so the person picks. */
export function ChooseGymPage() {
  const { me, chooseGym } = useAuth();
  const navigate = useNavigate();
  if (!me) return null;
  return (
    <Page title="Choose a gym" header={<AppHeader />}>
      <Stack>
        {me.gyms.map((g) => (
          <Button
            key={g.gymId}
            variant="secondary"
            onClick={async () => {
              await chooseGym(g.gymId);
              navigate(`/g/${g.gymId}`);
            }}
          >
            {g.name} · {g.role === 'admin' ? 'Admin' : 'Participant'}
          </Button>
        ))}
      </Stack>
    </Page>
  );
}
