import { createInterface } from 'node:readline';
import { type Readable, Writable } from 'node:stream';

export interface PromptStreams {
  input: Readable;
  output: Writable;
  /** A person at a terminal: ask twice and don't show what they type. */
  interactive: boolean;
}

/**
 * Reads a password without it ever being an argument, which would leave it in shell history and
 * the process list (research.md R9). Piped input gives one line, for scripts and tests.
 */
export async function readPassword({ input, output, interactive }: PromptStreams): Promise<string> {
  let showing = true;
  // Typed characters are echoed through this stream, so muting it hides them.
  const echo = new Writable({
    write(chunk: Buffer, _encoding, done) {
      if (showing) output.write(chunk);
      done();
    },
  });
  const reader = createInterface({ input, output: echo, terminal: interactive });
  const lines = reader[Symbol.asyncIterator]();

  const ask = async (question: string): Promise<string | undefined> => {
    if (interactive) {
      output.write(question);
      showing = false;
    }
    const { value, done } = await lines.next();
    if (interactive) {
      showing = true;
      output.write('\n');
    }
    return done ? undefined : (value as string);
  };

  try {
    const password = await ask('Password: ');
    if (!password) throw new Error('No password was given.');
    if (interactive && (await ask('Password again: ')) !== password) {
      throw new Error("The passwords don't match.");
    }
    return password;
  } finally {
    reader.close();
  }
}
