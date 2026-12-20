import { buildApp } from './app.ts';
import { loadApiConfig } from './config.ts';
import { connect, isReachable } from './db/connection.ts';

const config = loadApiConfig(process.env);
const db = connect(config.databaseUrl);
const app = buildApp({ isDatabaseReachable: () => isReachable(db), logger: true });

app.addHook('onClose', () => db.destroy());
process.once('SIGTERM', () => app.close());

await app.listen({ host: '0.0.0.0', port: 3000 });
