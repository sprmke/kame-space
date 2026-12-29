// ui/vercel.json `ignoreCommand` entry. Exit 0 skips the build; any other exit, a crash included, builds.
process.exitCode = 1;

const { changedFiles, decide } = await import('./vercel-ignore-build.mjs');

const previousSha = process.env.VERCEL_GIT_PREVIOUS_SHA;
const files = previousSha ? changedFiles(previousSha) : null;
const verdict = decide(process.env, files);
const why = !previousSha
  ? 'no previous deploy'
  : files === null
    ? 'git diff failed'
    : `${files.length} changed files`;
console.log(`ignore build step: ${verdict} (${why})`);
process.exitCode = verdict === 'skip' ? 0 : 1;
