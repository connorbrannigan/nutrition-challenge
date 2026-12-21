import { readFileSync } from 'node:fs';
import path from 'node:path';

import { Ajv } from 'ajv';
import ajvFormats from 'ajv-formats';
import { parse } from 'yaml';

const contract = parse(
  readFileSync(path.join(__dirname, '../../../../packages/contracts/openapi.yaml'), 'utf8'),
);
// ajv-formats is CommonJS; under ES module types its function is the default export's default.
const addFormats = ajvFormats.default;
const ajv = addFormats(new Ajv({ strict: false })).addSchema(contract, 'contract');

const lookUp = (segments: string[]): unknown =>
  segments.reduce<unknown>(
    (node, segment) => (node as Record<string, unknown> | undefined)?.[segment],
    contract,
  );

/**
 * Fails unless the contract describes this status for the operation and the body matches it.
 * Every operation's tests call this, so what a page does is what the published API offers (FR-020).
 */
export function expectToMatchContract(
  operation: { method: string; path: string },
  response: { statusCode: number; json(): unknown },
): void {
  let segments = [
    'paths',
    operation.path,
    operation.method,
    'responses',
    String(response.statusCode),
  ];
  // A response defined once under components/responses is referenced with $ref.
  const ref = (lookUp(segments) as { $ref?: string } | undefined)?.$ref;
  if (ref) segments = ref.replace('#/', '').split('/');
  segments = [...segments, 'content', 'application/json', 'schema'];
  const pointer = segments
    .map((segment) => encodeURIComponent(segment.replaceAll('~', '~0').replaceAll('/', '~1')))
    .join('/');
  const validate = ajv.getSchema(`contract#/${pointer}`);
  if (!validate) throw new Error(`Not in the contract: ${segments.join(' ')}`);
  validate(response.json());
  expect(validate.errors ?? []).toEqual([]);
}

/** Fails unless the body matches a named schema in the contract, e.g. 'Error'. */
export function expectToMatchSchema(name: string, body: unknown): void {
  const validate = ajv.getSchema(`contract#/components/schemas/${name}`);
  if (!validate) throw new Error(`No schema named ${name} in the contract`);
  validate(body);
  expect(validate.errors ?? []).toEqual([]);
}
