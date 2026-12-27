// Vercel "Ignored Build Step" for the ui project (ui/vercel.json `ignoreCommand`, #806).
// Exit 0 skips the build, exit 1 builds. A preview is skipped only when every file changed
// since the branch's last deploy is in a path the app never reads; anything else builds.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Any path that does not reach the verdict below builds: exit 0 would skip, production included.
process.exitCode = 1;

const NO_BUILD = [
  /^docs\//,
  /^[^/]+\.md$/,
  /^\.github\//,
  /^\.cursor\//,
  /^\.claude\//,
  /^supabase\/migrations\//,
  /^supabase\/functions\/(?!_shared\/)/,
];

export function decide(env, files) {
  if (env.VERCEL_ENV === 'production') return 'build';
  if (!env.VERCEL_GIT_PREVIOUS_SHA || !files || files.length === 0) return 'build';
  return files.every((file) => NO_BUILD.some((re) => re.test(file))) ? 'skip' : 'build';
}

export function changedFiles(previousSha, cwd = fileURLToPath(new URL('../..', import.meta.url))) {
  try {
    const out = execFileSync('git', ['diff', '--name-only', '--no-renames', previousSha, 'HEAD'], {
      encoding: 'utf8',
      cwd,
    });
    return out.split('\n').filter(Boolean);
  } catch {
    return null;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const previousSha = process.env.VERCEL_GIT_PREVIOUS_SHA;
  const files = previousSha ? changedFiles(previousSha) : null;
  const verdict = decide(process.env, files);
  console.log(`ignore build step: ${verdict} (${files ? files.length : 'no'} changed files)`);
  process.exit(verdict === 'skip' ? 0 : 1);
}
