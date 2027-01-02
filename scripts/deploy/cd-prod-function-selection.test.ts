// Runs the real "Detect backend changes" step of cd-prod.yml against a throwaway repo.
import { afterAll, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../..');
const temps: string[] = [];
afterAll(() => temps.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function stepScript(): string {
  const yml = readFileSync(join(ROOT, '.github/workflows/cd-prod.yml'), 'utf8');
  const step = yml.slice(yml.indexOf('\n        id: backend\n'));
  const lines = step.slice(step.indexOf('\n        run: |\n')).split('\n').slice(2);
  const end = lines.findIndex((line) => line.trim() !== '' && !line.startsWith('          '));
  return lines
    .slice(0, end)
    .map((line) => line.slice(10))
    .join('\n')
    .replace(/\$\{\{[^}]*\}\}/g, '');
}

const config = (extra: string) =>
  `project_id = "x"\n\n[functions.send-mail]\nverify_jwt = false\n${extra}`;

function selectedFunctions(changes: Record<string, string>): string | undefined {
  const dir = mkdtempSync(join(tmpdir(), 'cd-select-'));
  temps.push(dir);
  const repo = join(dir, 'repo');
  const env = { ...process.env, HOME: dir, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd: repo,
      env,
    })
      .toString()
      .trim();
  const commit = (files: Record<string, string>) => {
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, path)), { recursive: true });
      writeFileSync(join(repo, path), body);
    }
    git('add', ...Object.keys(files));
    git('commit', '-qm', 'c');
    return git('rev-parse', 'HEAD');
  };

  mkdirSync(join(repo, 'scripts/deploy'), { recursive: true });
  git('init', '-q');
  git('config', 'uploadpack.allowAnySHA1InWant', 'true');
  git('remote', 'add', 'origin', `file://${repo}`);
  cpSync(
    join(ROOT, 'scripts/deploy/changed-config-functions.py'),
    join(repo, 'scripts/deploy/changed-config-functions.py')
  );
  const previous = commit({
    'supabase/config.toml': config(''),
    'supabase/functions/send-mail/index.ts': '// v1\n',
  });
  const head = commit(changes);

  writeFileSync(join(dir, 'gh'), `#!/bin/sh\necho ${previous}\n`);
  chmodSync(join(dir, 'gh'), 0o755);
  const output = join(dir, 'output');
  writeFileSync(output, '');
  execFileSync('bash', ['-c', stepScript()], {
    cwd: repo,
    env: {
      ...env,
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_OUTPUT: output,
      GITHUB_SHA: head,
      RUNNER_TEMP: dir,
    },
  });
  return readFileSync(output, 'utf8')
    .match(/^functions=.*$/gm)
    ?.at(-1)
    ?.slice('functions='.length);
}

const TEST_FILE = { 'supabase/functions/tests/mail.test.ts': '// test\n' };

test('a config block change ships even when the only function change is a test', () => {
  const changes = { 'supabase/config.toml': config('static_files = ["a.html"]\n'), ...TEST_FILE };
  expect(selectedFunctions(changes)).toBe('send-mail');
});

test('a config change outside function blocks plus a test deploys everything', () => {
  const changes = { 'supabase/config.toml': config('').replace('"x"', '"y"'), ...TEST_FILE };
  expect(selectedFunctions(changes)).toBe('all');
});

test('a test-only change deploys no function', () => {
  expect(selectedFunctions(TEST_FILE)).toBe('none');
});
