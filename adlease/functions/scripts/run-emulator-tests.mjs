// Portable wrapper for `npm run test:emulator`.
// Sets the review-gate flag in the environment (inherited by the Functions
// emulator) instead of a bash-style VAR= prefix, so the script works on
// Windows, macOS and Linux identically.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const functionsDir = join(dirname(fileURLToPath(import.meta.url)), '..');
// Spawn node on the firebase-tools JS entry directly — .cmd shims cannot be
// spawned without a shell on Windows (EINVAL).
const firebaseBin = join(
  functionsDir,
  'node_modules',
  'firebase-tools',
  'lib',
  'bin',
  'firebase.js',
);

const child = spawn(
  process.execPath,
  [firebaseBin,
    'emulators:exec',
    '--config', join(functionsDir, '..', 'firebase.json'),
    '--project', 'demo-adlease',
    '--only', 'auth,firestore,functions',
    'node --test lib/test/*.test.js',
  ],
  {
    cwd: functionsDir,
    stdio: 'inherit',
    env: { ...process.env, ENABLE_VERIFICATION_REVIEW: 'true' },
  },
);

child.on('exit', (code) => process.exit(code ?? 1));
