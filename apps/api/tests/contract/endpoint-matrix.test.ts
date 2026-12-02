import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import YAML from 'yaml';

import { createHandlers } from '../../src/http/handlers';
import { endpointMatrix } from './endpoint-matrix';

const doc = YAML.parse(readFileSync(require.resolve('@nc/contracts/openapi.yaml'), 'utf8')) as {
  paths: Record<string, Record<string, { operationId?: string }>>;
};
const operationIds = Object.values(doc.paths).flatMap((item) =>
  Object.values(item).flatMap((op) => (op?.operationId ? [op.operationId] : [])),
);
// Handlers are only built here, never called, so a minimal config is enough.
const minimalDeps = { config: { appBaseUrl: '', cookieSecure: true } } as never;
const implemented = new Set(Object.keys(createHandlers(minimalDeps)));

it('lists every contract operation exactly once', () => {
  expect(Object.keys(endpointMatrix).sort()).toEqual([...operationIds].sort());
});

it.each(operationIds)('%s: implemented operations have their tests listed', (operationId) => {
  const entry = endpointMatrix[operationId];
  if (entry === 'pending') {
    expect(implemented.has(operationId)).toBe(false);
    return;
  }
  for (const [kind, coverage] of Object.entries(entry ?? {})) {
    if (typeof coverage === 'string') {
      expect(coverage).toMatch(/^n\/a: .{5,}/);
      continue;
    }
    expect({ kind, files: coverage.length }).toEqual({ kind, files: expect.any(Number) });
    expect(coverage.length).toBeGreaterThan(0);
    for (const file of coverage) expect(existsSync(join(__dirname, '..', file))).toBe(true);
  }
});
