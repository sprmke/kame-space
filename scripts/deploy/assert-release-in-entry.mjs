#!/usr/bin/env node
// CI guard: the built entry script must carry the commit ID. `wait-for-production-deploy.mjs`
// reads it there to see which release kamespace.com serves; if it moved to another file, the
// wait after every release would time out.
//
// Usage (after `bun run build`): GITHUB_SHA=<sha> node scripts/deploy/assert-release-in-entry.mjs [dist]
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { buildHasCommit } from './wait-for-production-deploy.mjs';

const dist = process.argv[2] ?? path.resolve(import.meta.dirname, '../../ui/dist');
const sha = process.env.GITHUB_SHA;
if (!sha) throw new Error('GITHUB_SHA is required.');

const readText = (file) =>
  readFileSync(path.join(dist, file === '/' ? 'index.html' : file), 'utf8');
if (!(await buildHasCommit(readText, sha))) {
  console.error(`assert-release-in-entry: ${sha} is not in the entry script of ${dist}.`);
  process.exit(1);
}
console.log('assert-release-in-entry: OK, the entry script carries the commit ID.');
