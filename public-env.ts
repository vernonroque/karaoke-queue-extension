import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Settings built into the extension and guest page. Anyone can read these, so no secrets. */
const NAMES = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'GUEST_URL'] as const;

export function publicEnv(): Record<string, string> {
  const file = fileURLToPath(new URL('.env', import.meta.url));
  // Values already set in the environment win over the file.
  if (existsSync(file)) process.loadEnvFile(file);
  return Object.fromEntries(
    NAMES.map((name) => {
      const value = process.env[name];
      if (!value) throw new Error(`${name} is missing. Set it in .env, or use tools/run_local.py.`);
      return [`__${name}__`, JSON.stringify(value)];
    }),
  );
}
