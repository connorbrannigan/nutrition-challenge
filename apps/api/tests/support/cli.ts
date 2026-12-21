import { execFile } from 'node:child_process';
import path from 'node:path';

export interface CliResult {
  code: number;
  output: string;
}

/** Runs a command the way a person would, as its own Node process. */
export function runCli(
  script: string,
  args: string[],
  env: Record<string, string | undefined>,
  input = '',
): Promise<CliResult> {
  const file = path.join(__dirname, '../../src/cli', script);
  return new Promise((resolve) => {
    const child = execFile(
      process.execPath,
      [file, ...args],
      { env: { PATH: process.env.PATH, ...env } },
      (error, stdout, stderr) => {
        const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
        resolve({ code, output: stdout + stderr });
      },
    );
    // Piped, as a script would; an empty input means none was given.
    child.stdin?.end(input);
  });
}
