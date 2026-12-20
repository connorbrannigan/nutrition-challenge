import { type AddressInfo, createServer, type Socket } from 'node:net';

import { sql } from 'kysely';

import { buildApp } from '../../src/app.ts';
import { connect, type Database, isReachable } from '../../src/db/connection.ts';
import { expectToMatchContract } from '../support/contract.ts';
import { createTestDatabase, type TestDatabase } from '../support/db.ts';

const health = { method: 'get', path: '/health' };

// No validation, authorization or cross-tenant tests: the endpoint is public, takes no input and
// returns no tenant data (plan.md, Constitution Check).
describe('GET /api/v1/health (FR-002)', () => {
  let database: TestDatabase;
  let db: Database;

  beforeAll(async () => {
    database = await createTestDatabase();
    db = connect(database.url);
  });
  afterAll(async () => {
    await db.destroy();
    await database.drop();
  });

  const getHealth = (target: Database) =>
    buildApp({ isDatabaseReachable: () => isReachable(target) }).inject('/api/v1/health');

  it('reports that the API and database are working', async () => {
    const response = await getHealth(db);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ api: 'ok', database: 'ok' });
    expectToMatchContract(health, response);
  });

  const expectUnavailable = async (port: number) => {
    const unreachable = connect(`postgres://app_user:top-secret@127.0.0.1:${port}/nutrition`);
    const started = Date.now();
    const response = await getHealth(unreachable);
    expect(Date.now() - started).toBeLessThan(3000);
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ api: 'ok', database: 'unavailable' });
    expectToMatchContract(health, response);
    await unreachable.destroy();
  };

  it('reports a database that refuses connections, without details', async () => {
    await expectUnavailable(1);
  });

  it('reports a database that never answers within 3 seconds', async () => {
    const sockets: Socket[] = [];
    const silent = createServer((socket) => sockets.push(socket));
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
    try {
      await expectUnavailable((silent.address() as AddressInfo).port);
    } finally {
      sockets.forEach((socket) => socket.destroy());
      silent.close();
    }
  });

  it('recovers by itself after the database drops its connections', async () => {
    expect((await getHealth(db)).statusCode).toBe(200);
    await database.cutConnections();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect((await getHealth(db)).statusCode).toBe(200);
  });

  it('connects as a role that is not a superuser and cannot bypass row-level security', async () => {
    const { rows } = await sql`
      SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user
    `.execute(db);
    expect(rows).toEqual([{ rolname: 'app_user', rolsuper: false, rolbypassrls: false }]);
  });
});
