import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '../../../..');
const read = (file: string): string => readFileSync(path.join(root, file), 'utf8');

const major = Number(read('.nvmrc').trim());

describe('Node.js version (FR-006)', () => {
  it('is the same in package.json as in .nvmrc', () => {
    const { engines } = JSON.parse(read('package.json')) as { engines: { node: string } };
    expect(engines.node).toMatch(new RegExp(`^>=${major}\\.\\d+ <${major + 1}$`));
  });

  it('is the same in every Dockerfile stage as in .nvmrc', () => {
    const majors = [...read('Dockerfile').matchAll(/^FROM node:(\d+)/gm)].map((m) => Number(m[1]));
    expect(majors.length).toBeGreaterThan(0);
    expect(new Set(majors)).toEqual(new Set([major]));
  });
});

describe('Mailpit version (FR-006)', () => {
  it('is the same in every Compose file', () => {
    const tags = ['compose.dev.yaml', 'compose.mailpit.yaml'].map(
      (file) => read(file).match(/image: axllent\/mailpit:(\S+)/)?.[1],
    );
    expect(tags[0]).toBeDefined();
    expect(tags[1]).toBe(tags[0]);
  });
});
