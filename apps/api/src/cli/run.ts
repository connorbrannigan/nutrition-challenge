/** Runs a command; on failure prints only the reason and exits with 1. */
export async function run(command: () => Promise<string>): Promise<void> {
  try {
    console.log(await command());
  } catch (err) {
    console.error(reasonFor(err));
    process.exitCode = 1;
  }
}

function reasonFor(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  // Failing to connect to every address of a host gives an error with a code but no message.
  return err.message || String((err as NodeJS.ErrnoException).code ?? err.name);
}
