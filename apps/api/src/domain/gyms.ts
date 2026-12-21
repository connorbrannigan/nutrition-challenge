import type { GymState } from '../db/connection.ts';
import { cleanName, invalid } from './accounts.ts';

// Gym rules (FR-015, FR-016; research.md R7). Messages never repeat what was typed.

export interface NewGym {
  name: string;
}

/** Trimmed, NFC-normalized, 1 to 100 characters. Anything else in the body is ignored. */
export function parseNewGym(body: unknown): NewGym {
  const raw = typeof body === 'object' && body !== null ? (body as { name?: unknown }).name : null;
  const name = cleanName(raw);
  if (name === null) throw invalid({ name: 'Enter a gym name of 1 to 100 characters.' });
  return { name };
}

/** The list filter: active gyms unless removed ones are asked for. */
export function parseGymStatus(raw: unknown): GymState {
  if (raw === undefined) return 'active';
  if (raw === 'active' || raw === 'removed') return raw;
  throw invalid({ status: 'Choose active or removed gyms.' });
}
