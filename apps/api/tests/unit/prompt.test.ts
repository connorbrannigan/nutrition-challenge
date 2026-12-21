import { PassThrough } from 'node:stream';

import { readPassword } from '../../src/cli/prompt.ts';

function streams() {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = '';
  output.on('data', (chunk: Buffer) => (shown += chunk.toString()));
  return { input, output, shown: () => shown };
}

describe('reading a password (FR-005, research.md R9)', () => {
  it('asks twice in a terminal without showing what is typed', async () => {
    const io = streams();
    const password = readPassword({ ...io, interactive: true });
    io.input.write('correct horse battery\n');
    await new Promise((resolve) => setImmediate(resolve));
    io.input.write('correct horse battery\n');
    await expect(password).resolves.toBe('correct horse battery');
    expect(io.shown()).toContain('Password:');
    expect(io.shown()).toContain('Password again:');
    expect(io.shown()).not.toContain('correct horse');
  });

  it("refuses passwords that don't match", async () => {
    const io = streams();
    const password = readPassword({ ...io, interactive: true });
    io.input.write('correct horse battery\nsomething else entirely\n');
    await expect(password).rejects.toThrow("The passwords don't match.");
  });

  it('reads one line when the input is piped, without prompts', async () => {
    const io = streams();
    io.input.end('correct horse battery\nignored\n');
    await expect(readPassword({ ...io, interactive: false })).resolves.toBe(
      'correct horse battery',
    );
    expect(io.shown()).toBe('');
  });

  it('fails clearly when piped input is empty', async () => {
    const io = streams();
    io.input.end('');
    await expect(readPassword({ ...io, interactive: false })).rejects.toThrow(
      'No password was given.',
    );
  });
});
