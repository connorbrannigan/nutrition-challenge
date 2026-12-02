import { createInterface } from 'node:readline/promises';

import { createPlatformDatabase } from '../platform/connection';
import { bootstrapOrchestrator } from './bootstrap';

// Usage: npm run create-orchestrator --workspace apps/api -- --email you@example.com

/** Reads a line without echoing it (for passwords). */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) return reject(new Error('Run this in an interactive terminal.'));
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    let value = '';
    const onData = (chunk: Buffer) => {
      for (const ch of chunk.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          return resolve(value);
        }
        if (ch === '\u0003') process.exit(130); // Ctrl+C
        value = ch === '\u007f' ? value.slice(0, -1) : value + ch; // Backspace
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const emailIndex = process.argv.indexOf('--email');
  const email = emailIndex > -1 ? process.argv[emailIndex + 1] : undefined;
  if (!email) throw new Error('Usage: create-orchestrator --email you@example.com');
  const url = process.env.DATABASE_PLATFORM_URL;
  if (!url) throw new Error('DATABASE_PLATFORM_URL is not set (see .env.example)');

  // Prompts need a terminal (the password is typed hidden, never passed as an argument).
  // Without one, piped input ends mid-prompt and Node would exit silently with status 0.
  if (!process.stdin.isTTY) throw new Error('Run this in an interactive terminal.');

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const firstName = await rl.question('First name: ');
  const lastName = await rl.question('Last name: ');
  rl.close();
  const password = await askHidden('Password (12+ characters): ');
  if ((await askHidden('Repeat password: ')) !== password) {
    throw new Error('The passwords do not match.');
  }

  const platform = createPlatformDatabase(url);
  try {
    const result = await bootstrapOrchestrator(platform, { email, firstName, lastName, password });
    if (!result.created) throw new Error(result.reason);
    console.log(`Created orchestrator ${email}. Sign in at the web app.`);
  } finally {
    await platform.destroy();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
