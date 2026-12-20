import { readFileSync } from 'node:fs';
import path from 'node:path';

import { Ajv } from 'ajv';
import { parse } from 'yaml';

const contract = parse(
  readFileSync(path.join(__dirname, '../../../../packages/contracts/openapi.yaml'), 'utf8'),
);
const ajv = new Ajv({ strict: false }).addSchema(contract, 'contract');

/** Fails unless the contract describes this status for the operation and the body matches it. */
export function expectToMatchContract(
  operation: { method: string; path: string },
  response: { statusCode: number; json(): unknown },
): void {
  const segments = [
    'paths',
    operation.path,
    operation.method,
    'responses',
    String(response.statusCode),
    'content',
    'application/json',
    'schema',
  ];
  const pointer = segments
    .map((segment) => encodeURIComponent(segment.replaceAll('~', '~0').replaceAll('/', '~1')))
    .join('/');
  const validate = ajv.getSchema(`contract#/${pointer}`);
  if (!validate) throw new Error(`Not in the contract: ${segments.join(' ')}`);
  validate(response.json());
  expect(validate.errors ?? []).toEqual([]);
}
