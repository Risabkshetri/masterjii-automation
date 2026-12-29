// Minimal flag parsing shared by the CLI scripts: `--key value` and boolean `--flag`.
const argv = process.argv.slice(2);

export function flag(name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : undefined;
}

export const has = (name: string) => argv.includes(`--${name}`);

/** Run an async CLI entry point: print the error message (not a stack) and exit 1 on failure. */
export function runCli(main: () => Promise<void>) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
