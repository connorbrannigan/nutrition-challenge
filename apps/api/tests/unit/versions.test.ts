import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '../../../..');
const read = (file: string): string => readFileSync(path.join(root, file), 'utf8');

const major = Number(read('.nvmrc').trim());

describe('Node.js version (FR-006)', () => {
  it('is the same in package.json as in .nvmrc', () => {
    const { engines } = JSON.parse(read('package.json')) as { engines: { node: string } };
    expect(engines.node).toMatch(new RegExp(`^>=${major}\\.\\d+ <${major + 1}$`));
  });

  // The Dockerfile arrives with User Story 3 (T030), which removes this condition.
  (existsSync(path.join(root, 'Dockerfile')) ? it : it.skip)(
    'is the same in every Dockerfile stage as in .nvmrc',
    () => {
      const majors = [...read('Dockerfile').matchAll(/^FROM node:(\d+)/gm)].map((m) =>
        Number(m[1]),
      );
      expect(majors.length).toBeGreaterThan(0);
      expect(new Set(majors)).toEqual(new Set([major]));
    },
  );
});
