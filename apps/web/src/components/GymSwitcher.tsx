import { useNavigate } from 'react-router';

import { useAuth } from '../auth/AuthProvider';
import { SelectField } from '.';

const ROLE = { admin: 'Admin', participant: 'Participant' } as const;

/**
 * Switches the current gym (FR-019): open the list, pick a gym, so 2 taps (SC-003). Only for
 * people with more than one gym; the header shows just the name otherwise (US4-3).
 */
export function GymSwitcher({ gymId }: { gymId: string }) {
  const { me, chooseGym } = useAuth();
  const navigate = useNavigate();
  if (!me) return null;
  return (
    <SelectField
      label="Current gym"
      value={gymId}
      options={me.gyms.map((g) => ({ value: g.gymId, label: `${g.name} · ${ROLE[g.role]}` }))}
      onChange={async (e) => {
        const next = e.target.value;
        await chooseGym(next);
        navigate(`/g/${next}`);
      }}
    />
  );
}
