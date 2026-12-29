#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const STATE_DIR = resolve(ROOT, '.local/verify-kame-space');
const STATE_FILE = resolve(STATE_DIR, 'state.json');
const CONSOLE_FILE = resolve(STATE_DIR, 'console.jsonl');
const STACK_API = 'http://127.0.0.1:54321';
const KAME_OPS_EVIDENCE = resolve(homedir(), 'Projects/personal-projects/kame-ops/state/evidence');
export const SEED_PASSWORD = 'seed-password';
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const PORT_RANGE = [5200, 5299];
const WIDTH_RANGE = [320, 3840];
const PORT_LIMITS = [1, 65535];
const SECRET_PARAM =
  /([?&#;][\w.-]*?(?:token|access|code|key|secret|password|passwd|pass|sig|signature|auth|session|jwt|otp|nonce)[\w.-]*=)[^&#\s"'\\]+/gi;

const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g;

export const redact = (text) =>
  text.replace(SECRET_PARAM, '$1[redacted]').replace(JWT, '[redacted-jwt]');
export const VIEWPORTS = [375, 390, 768, 1024, 1440];
const DESKTOP = VIEWPORTS.at(-1);
const DEVICE_HEIGHTS = { 375: 667, 390: 844, 768: 1024, 1024: 768, 1440: 900 };
export const viewportHeight = (width) => DEVICE_HEIGHTS[width] ?? (width < 768 ? 812 : 900);
export const isTouch = (width) => width < 1024;

const LOCAL_ONLY_VITE_ENV = {
  VITE_SUPABASE_URL: `${STACK_API}/functions/v1`,
  VITE_API_URL: `${STACK_API}/functions/v1`,
  VITE_SUPABASE_PROJECT_URL: STACK_API,
  VITE_LOCAL_TEST_EMAIL: 'seed-owner@example.com',
  VITE_LOCAL_GUEST_EMAIL: 'guest.demo@example.com',
  VITE_POSTHOG_KEY: '',
  VITE_SENTRY_DSN: '',
};

const USERS = {
  owner: {
    page: '/for-hosts/login',
    button: 'Use local owner account',
    email: 'seed-owner@example.com',
  },
  guest: {
    page: '/for-guests/login',
    button: 'Use local guest account',
    email: 'guest.demo@example.com',
  },
};

export const COMMANDS = {
  up: {
    args: [],
    flags: { fresh: 'boolean', port: 'number', theme: 'string' },
    help: "Start this worktree's UI (or reuse its running one) and a headless browser. --theme light|dark (default light).",
    example: 'node control.mjs up',
  },
  doctor: {
    args: [],
    flags: {},
    help: 'Is the instance ours, local-only and answering; signs the seed owner in once (a local session).',
    example: 'node control.mjs doctor',
  },
  open: {
    args: ['path'],
    flags: { width: 'number' },
    help: 'Navigate to an app path and wait for the network to settle.',
    example: 'node control.mjs open /properties/kame-home/form',
  },
  snapshot: {
    args: [],
    flags: { width: 'number' },
    help: 'Accessibility tree of the current page (roles and names to click and fill).',
    example: 'node control.mjs snapshot',
  },
  screenshot: {
    args: ['file?'],
    flags: { pr: 'number', name: 'string', width: 'number', full: 'boolean' },
    help: 'PNG of the current page. --pr writes to the kame-ops evidence folder for the HEAD commit.',
    example: 'node control.mjs screenshot --pr 730 --name bookings --width 375',
  },
  click: {
    args: ['role', 'name'],
    flags: { exact: 'boolean', nth: 'number' },
    help: 'Click the element with this ARIA role and accessible name.',
    example: 'node control.mjs click button "Continue"',
  },
  fill: {
    args: ['label', 'text'],
    flags: { exact: 'boolean', nth: 'number' },
    help: 'Type into the field with this label (falls back to placeholder).',
    example: 'node control.mjs fill "Email" guest.demo@example.com',
  },
  press: {
    args: ['keys'],
    flags: {},
    help: 'Press a key or chord on the focused element.',
    example: 'node control.mjs press Enter',
  },
  'wait-settle': {
    args: [],
    flags: {},
    help: 'Wait until the network is idle (up to 10s).',
    example: 'node control.mjs wait-settle',
  },
  console: {
    args: [],
    flags: { clear: 'boolean' },
    help: 'Console errors, page errors and 4xx/5xx responses seen since up.',
    example: 'node control.mjs console --clear',
  },
  login: {
    args: ['user'],
    flags: {},
    help: `Sign in through the real login page as a seeded user: ${Object.keys(USERS).join(', ')}.`,
    example: 'node control.mjs login owner',
  },
  down: {
    args: [],
    flags: {},
    help: "Stop only the processes this worktree's up started (by PID). The shared stack stays up.",
    example: 'node control.mjs down',
  },
};

export class UsageError extends Error {}

const HELP = { command: 'help', args: {}, flags: {} };
const isHelp = (token) => token === '--help' || token === '-h';

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command === undefined || isHelp(command)) return HELP;
  const spec = COMMANDS[command];
  if (!spec) throw new UsageError(`unknown command "${command}"; run --help`);

  const positionals = [];
  const flags = {};
  let flagsEnded = false;
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (!flagsEnded && token === '--') {
      flagsEnded = true;
      continue;
    }
    if (!flagsEnded && isHelp(token)) return HELP;
    if (flagsEnded || !token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const [rawName, inline] = token.slice(2).split(/=(.*)/s, 2);
    const type = spec.flags[rawName];
    if (!type) throw new UsageError(`${command} has no --${rawName} flag; run --help`);
    if (type === 'boolean') {
      if (inline !== undefined) throw new UsageError(`--${rawName} takes no value`);
      flags[rawName] = true;
      continue;
    }
    const value = inline ?? rest[++i];
    if (value === undefined) throw new UsageError(`--${rawName} needs a value`);
    if (type === 'number') {
      if (!/^\d+$/.test(value)) throw new UsageError(`--${rawName} must be a whole number`);
      flags[rawName] = Number(value);
    } else {
      flags[rawName] = value;
    }
  }

  if (flags.port !== undefined && (flags.port < PORT_LIMITS[0] || flags.port > PORT_LIMITS[1])) {
    throw new UsageError(`--port must be between ${PORT_LIMITS[0]} and ${PORT_LIMITS[1]}`);
  }
  if (flags.width !== undefined && (flags.width < WIDTH_RANGE[0] || flags.width > WIDTH_RANGE[1])) {
    throw new UsageError(`--width must be between ${WIDTH_RANGE[0]} and ${WIDTH_RANGE[1]}`);
  }
  const required = spec.args.filter((name) => !name.endsWith('?'));
  if (positionals.length < required.length) {
    throw new UsageError(`${command} needs <${required.join('> <')}>; e.g. ${spec.example}`);
  }
  if (positionals.length > spec.args.length) {
    throw new UsageError(
      `${command} takes at most ${spec.args.length} argument(s); quote values with spaces`
    );
  }
  const args = {};
  spec.args.forEach((name, i) => {
    if (positionals[i] !== undefined) args[name.replace('?', '')] = positionals[i];
  });
  if (command === 'screenshot' && args.file !== undefined && flags.pr !== undefined) {
    throw new UsageError('screenshot takes a file path or --pr <n>, not both');
  }
  return { command, args, flags };
}

function helpText() {
  const lines = [
    'verify-kame-space control CLI: launch, drive and inspect Kame Space on local seed data.',
    'Every command prints one JSON object; ok:false comes with a hint.',
    '',
    'Usage: node .agents/skills/verify-kame-space/control.mjs <command> [args] [--flags]',
    '',
  ];
  for (const [name, spec] of Object.entries(COMMANDS)) {
    const args = spec.args.map((a) => (a.endsWith('?') ? `[${a.slice(0, -1)}]` : `<${a}>`));
    const flags = Object.entries(spec.flags).map(([f, t]) =>
      t === 'boolean' ? `[--${f}]` : `[--${f} <${t}>]`
    );
    lines.push(`  ${[name, ...args, ...flags].join(' ')}`);
    lines.push(`      ${spec.help}`);
    lines.push(`      e.g. ${spec.example}`);
  }
  return lines.join('\n');
}

class CliError extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint;
  }
}

function readStateFile() {
  return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};
}

function readState() {
  if (!existsSync(STATE_FILE)) {
    throw new CliError(
      'no instance for this worktree',
      'run `node control.mjs up` in this worktree'
    );
  }
  const state = readStateFile();
  if (!state.browser) {
    throw new CliError(
      `up (pid ${state.claimedBy}) is still starting in this worktree`,
      'wait for it; if it died, run `node control.mjs down`'
    );
  }
  return state;
}

export const claimOf = (pid) => ({ claimedBy: pid, claimedStart: psField(pid, 'lstart') });

export const claimLive = ({ claimedBy, claimedStart }) =>
  alive(claimedBy) && psField(claimedBy, 'lstart') === claimedStart;

export function claimFile(path, content) {
  try {
    writeFileSync(path, content, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new CliError('another up is starting in this worktree', 'wait for it, then run doctor');
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function psField(pid, field) {
  try {
    return execFileSync('ps', ['-o', `${field}=`, '-p', String(pid)], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function listenerPid(port) {
  try {
    const out = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], {
      encoding: 'utf8',
    });
    return Number(out.trim().split('\n')[0]) || null;
  } catch {
    return null;
  }
}

function cwdOf(pid) {
  try {
    const out = execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], {
      encoding: 'utf8',
    });
    return (
      out
        .split('\n')
        .find((l) => l.startsWith('n'))
        ?.slice(1) ?? ''
    );
  } catch {
    return '';
  }
}

export const insideDir = (root, path) => path === root || path.startsWith(`${root}/`);

function uiListener(port) {
  const pid = listenerPid(port);
  return pid && { pid, pgid: Number(psField(pid, 'pgid')), cwd: cwdOf(pid) };
}

export function uiOwned(ui, listener, root) {
  if (!listener) return false;
  return ui.reused ? insideDir(root, listener.cwd) : listener.pgid === ui.pid;
}

export const isLocalUrl = (value) =>
  /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(value ?? '');

export function apiTargetsLocal(env) {
  if (!env?.VITE_SUPABASE_URL) return false;
  return [env.VITE_SUPABASE_URL, env.VITE_API_URL, env.VITE_SUPABASE_PROJECT_URL]
    .filter(Boolean)
    .every(isLocalUrl);
}

export const sameOrigin = (target, base) => new URL(target, base).origin === new URL(base).origin;

function writeState(state) {
  writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);
}

function portFree(port) {
  return new Promise((done) => {
    const server = createServer();
    server.once('error', () => done(false));
    server.listen(port, '127.0.0.1', () => server.close(() => done(true)));
  });
}

function freePort() {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });
}

async function httpStatus(url, init) {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(5000) });
    return res.status;
  } catch {
    return 0;
  }
}

async function waitFor(check, timeoutMs, pid) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return true;
    if (pid && !alive(pid)) return false;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function gitHead() {
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
}

function stickyPort() {
  const file = resolve(ROOT, '.local/vite-port');
  const value = existsSync(file) ? Number(readFileSync(file, 'utf8').trim()) : NaN;
  return Number.isInteger(value) ? value : null;
}

async function pickPort(requested) {
  if (requested) {
    if (await portFree(requested)) return requested;
    throw new CliError(
      `port ${requested} is owned by pid ${listenerPid(requested)}, not this run`,
      'drop --port to let up pick a free one'
    );
  }
  for (let port = PORT_RANGE[0]; port <= PORT_RANGE[1]; port++) {
    if (await portFree(port)) return port;
  }
  throw new CliError(
    `no free port in ${PORT_RANGE.join('-')}`,
    'stop a UI you started earlier with `control.mjs down`'
  );
}

function startDetached(command, args, { cwd, env, log }) {
  const fd = openSync(log, 'w');
  const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', fd, fd] });
  child.unref();
  return child.pid;
}

async function stackHealthy() {
  return (await httpStatus(`${STACK_API}/functions/v1/get-health`)) === 200;
}

export function upConflict(state, { fresh, port }) {
  if (fresh) return 'already up; --fresh only applies to a new instance';
  if (port !== undefined && port !== state.ui.port) {
    return `already up on port ${state.ui.port}; --port ${port} only applies to a new instance`;
  }
  return null;
}

async function up({ fresh, port, theme }) {
  if (theme && !['light', 'dark'].includes(theme)) {
    throw new UsageError('--theme must be light or dark');
  }
  if (existsSync(STATE_FILE)) {
    const state = readState();
    if (alive(state.browser.pid) && uiOwned(state.ui, uiListener(state.ui.port), ROOT)) {
      const conflict = upConflict(state, { fresh, port });
      if (conflict) throw new CliError(conflict, 'run `node control.mjs down`, then up again');
      const note =
        theme && theme !== state.theme
          ? `already up with theme ${state.theme}; run down, then up --theme ${theme}`
          : undefined;
      return { ok: true, alreadyUp: true, note, ...state };
    }
    throw new CliError(
      'a previous run left a stale state file',
      'run `node control.mjs down`, then up again'
    );
  }
  if (!(await stackHealthy())) {
    throw new CliError(
      `the shared local Supabase stack is not healthy (${STACK_API}/functions/v1/get-health)`,
      'start it once with `./dev.sh` in a terminal you keep open; control.mjs never starts, stops or restarts it'
    );
  }
  const vite = resolve(ROOT, 'node_modules/.bin/vite');
  if (!existsSync(vite)) throw new CliError('dependencies are not installed', 'run `bun install`');
  const { chromium } = await import('playwright');
  const executable = chromium.executablePath();
  if (!existsSync(executable)) {
    throw new CliError(
      `Playwright Chromium is not installed at ${executable}`,
      'NEEDS MIKE: install the Playwright browsers; agents never run playwright install'
    );
  }
  mkdirSync(STATE_DIR, { recursive: true });
  claimFile(STATE_FILE, `${JSON.stringify(claimOf(process.pid))}\n`);
  try {
    return await startInstance({ fresh, port, theme, executable, vite });
  } catch (error) {
    const left = readStateFile();
    if (!left.browser && left.claimedBy === process.pid) rmSync(STATE_FILE, { force: true });
    throw error;
  }
}

async function startInstance({ fresh, port, theme, executable, vite }) {
  let ui;
  let reuseSkipped;
  const sticky = stickyPort();
  const owner = sticky ? listenerPid(sticky) : null;
  if (!fresh && !port && owner && insideDir(ROOT, cwdOf(owner))) {
    const url = `http://127.0.0.1:${sticky}`;
    if (apiTargetsLocal(await servedEnv(url))) {
      ui = { port: sticky, url, pid: null, reused: true, ownerPid: owner };
    } else {
      reuseSkipped = `the UI on port ${sticky} does not use the local API; started a local-only one`;
    }
  }
  if (!ui) {
    const uiPort = await pickPort(port);
    const log = resolve(STATE_DIR, 'ui.log');
    const pid = startDetached(
      vite,
      ['--host', '127.0.0.1', '--port', String(uiPort), '--strictPort'],
      { cwd: resolve(ROOT, 'ui'), env: { ...process.env, ...LOCAL_ONLY_VITE_ENV }, log }
    );
    ui = {
      port: uiPort,
      url: `http://127.0.0.1:${uiPort}`,
      pid,
      pidStart: psField(pid, 'lstart'),
      reused: false,
      log,
    };
  }

  try {
    return await startBrowser({ ui, reuseSkipped, theme, executable });
  } catch (error) {
    if (!ui.reused && !readStateFile().browser) await stopGroup(ui, /vite/);
    throw error;
  }
}

async function startBrowser({ ui, reuseSkipped, theme, executable }) {
  const head = gitHead();
  const cdpPort = await freePort();
  const profile = resolve(STATE_DIR, 'profile');
  const browserLog = resolve(STATE_DIR, 'browser.log');
  const browserPid = startDetached(
    executable,
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profile}`,
      `--window-size=${DESKTOP},${viewportHeight(DESKTOP)}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { cwd: STATE_DIR, env: process.env, log: browserLog }
  );

  const state = {
    worktree: ROOT,
    head,
    startedAt: new Date().toISOString(),
    theme: theme ?? 'light',
    viewport: DESKTOP,
    ui,
    browser: {
      pid: browserPid,
      pidStart: psField(browserPid, 'lstart'),
      cdpPort,
      profile,
      log: browserLog,
    },
  };
  if (readStateFile().claimedBy !== process.pid) {
    throw new CliError('the state file is no longer claimed by this up', 'run down, then up again');
  }
  writeState(state);
  writeFileSync(CONSOLE_FILE, '');

  const uiReady = await waitFor(
    async () =>
      (await httpStatus(ui.url)) === 200 && (ui.reused || uiOwned(ui, uiListener(ui.port), ROOT)),
    90_000,
    ui.pid
  );
  if (!uiReady) {
    throw new CliError(
      `UI did not answer on ${ui.url}`,
      `read ${ui.log ?? 'the UI terminal'}, then run down`
    );
  }
  const browserReady = await waitFor(
    async () => (await httpStatus(`http://127.0.0.1:${cdpPort}/json/version`)) === 200,
    30_000,
    browserPid
  );
  if (!browserReady)
    throw new CliError('headless browser did not start', `read ${browserLog}, then run down`);
  await withPage(
    DESKTOP,
    async (page) => {
      await page.goto(ui.url, { waitUntil: 'domcontentloaded' });
      await page.evaluate((value) => localStorage.setItem('kame-ui-theme', value), state.theme);
      await page.reload({ waitUntil: 'domcontentloaded' });
      return {};
    },
    { navigates: true }
  );
  return { ok: true, reuseSkipped, ...state };
}

async function stopGroup({ pid, pidStart }, expect) {
  if (!alive(pid)) return 'not running';
  if (!expect.test(psField(pid, 'command')) || psField(pid, 'lstart') !== pidStart) {
    return 'pid reused by another program; left alone';
  }
  try {
    process.kill(-pid, 'SIGTERM');
    if (await waitFor(async () => !alive(pid), 5000)) return 'stopped';
    process.kill(-pid, 'SIGKILL');
    return 'killed';
  } catch {
    return 'not running';
  }
}

async function down() {
  if (!existsSync(STATE_FILE)) return { ok: true, stopped: [], note: 'nothing to stop' };
  const state = readStateFile();
  if (!state.browser) {
    if (claimLive(state)) {
      throw new CliError(
        `up (pid ${state.claimedBy}) is still starting in this worktree`,
        'wait for it to finish, then run down'
      );
    }
    rmSync(STATE_FILE);
    return { ok: true, stopped: [], note: 'removed the claim of an up that did not finish' };
  }
  const stopped = [];
  stopped.push({
    what: 'browser',
    pid: state.browser.pid,
    result: await stopGroup(state.browser, /chrom/i),
  });
  if (state.ui.reused) {
    stopped.push({ what: 'ui', pid: state.ui.ownerPid, result: 'reused, not ours; left running' });
  } else {
    stopped.push({ what: 'ui', pid: state.ui.pid, result: await stopGroup(state.ui, /vite/) });
  }
  if (insideDir(STATE_DIR, state.browser.profile)) {
    rmSync(state.browser.profile, { recursive: true, force: true });
  }
  rmSync(STATE_FILE);
  return { ok: true, stopped, stack: 'shared local Supabase left running' };
}

async function servedEnv(uiUrl) {
  const res = await fetch(`${uiUrl}/src/lib/supabase/client.ts`, {
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  return res ? parseServedEnv(await res.text()) : null;
}

export function parseServedEnv(moduleText) {
  const match = moduleText.match(/import\.meta\.env = (\{.*?\});/);
  try {
    return match ? JSON.parse(match[1]) : null;
  } catch {
    return null;
  }
}

async function doctor() {
  const checks = [];
  const add = (name, ok, detail, hint) =>
    checks.push({ name, ok, detail, ...(ok ? {} : { hint }) });
  const state = readState();

  const listener = uiListener(state.ui.port);
  add(
    'ui-owner',
    uiOwned(state.ui, listener, ROOT),
    `port ${state.ui.port} pid ${listener?.pid ?? 'none'}`,
    'run down, then up'
  );
  const uiStatus = await httpStatus(state.ui.url);
  add(
    'ui-answers',
    uiStatus === 200,
    `${state.ui.url} -> ${uiStatus}`,
    `read ${state.ui.log ?? 'the UI terminal'}`
  );

  const head = gitHead();
  add(
    'head',
    true,
    head === state.head
      ? head
      : `up at ${state.head.slice(0, 12)}, now ${head.slice(0, 12)} (Vite serves live source)`
  );

  const env = uiStatus === 200 ? await servedEnv(state.ui.url) : null;
  const apiUrls = env
    ? [env.VITE_SUPABASE_URL, env.VITE_API_URL, env.VITE_SUPABASE_PROJECT_URL]
    : [];
  const local = apiTargetsLocal(env);
  add(
    'api-is-local',
    local,
    env ? apiUrls.filter(Boolean).join(', ') : 'could not read the served env',
    'down, then `up --fresh` so control.mjs forces the local API'
  );

  add(
    'stack',
    await stackHealthy(),
    `${STACK_API}/functions/v1/get-health`,
    'start the shared stack once with ./dev.sh'
  );

  if (local && !env.VITE_SUPABASE_ANON_KEY) {
    add('seed-owner-signs-in', false, 'no anon key in the served env', 'check ui/.env.development');
  } else if (local) {
    const res = await fetch(`${STACK_API}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: USERS.owner.email, password: SEED_PASSWORD }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    add(
      'seed-owner-signs-in',
      res?.status === 200,
      `${USERS.owner.email} -> ${res?.status ?? 'no answer'}`,
      'run `bun run seed:local`'
    );
  }

  const cdp = await httpStatus(`http://127.0.0.1:${state.browser.cdpPort}/json/version`);
  add(
    'browser',
    alive(state.browser.pid) && cdp === 200,
    `pid ${state.browser.pid} cdp ${cdp}`,
    'run down, then up'
  );

  return { ok: checks.every((c) => c.ok), checks };
}

async function assertUiOurs(state) {
  if (!uiOwned(state.ui, uiListener(state.ui.port), ROOT)) {
    throw new CliError(
      `the UI on ${state.ui.url} is no longer this worktree's`,
      'run `node control.mjs down`, then up'
    );
  }
  if (state.ui.reused && !apiTargetsLocal(await servedEnv(state.ui.url))) {
    throw new CliError(
      `the UI on ${state.ui.url} no longer uses the local API`,
      'run down, then up --fresh'
    );
  }
}

async function withPage(width, action, { navigates = false } = {}) {
  const state = readState();
  if (!alive(state.browser.pid)) {
    throw new CliError('the browser from up is gone', 'run `node control.mjs down`, then up');
  }
  await assertUiOurs(state);
  if (width && width !== state.viewport) writeState({ ...state, viewport: width });
  const viewportWidth = width ?? state.viewport;
  const { browser, page: openPage } = await connect(state);
  const page = openPage ?? (await browser.contexts()[0].newPage());
  const height = viewportHeight(viewportWidth);
  const touch = isTouch(viewportWidth);
  const resized = await page.evaluate(
    ([w, h, touch]) =>
      innerWidth !== w || innerHeight !== h || matchMedia('(pointer: coarse)').matches !== touch,
    [viewportWidth, height, touch]
  );
  await page.setViewportSize({ width: viewportWidth, height });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: viewportWidth,
    height,
    deviceScaleFactor: 0,
    mobile: touch,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: touch,
    maxTouchPoints: touch ? 5 : 1,
  });
  if (resized) await waitForStableLayout(page);
  const betweenCommands = await drainErrors(page);

  const consoleErrors = [];
  const httpErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${String(err).slice(0, 300)}`));
  page.on('response', (res) => {
    if (res.status() >= 400)
      httpErrors.push(`${res.status()} ${res.request().method()} ${res.url().slice(0, 200)}`);
  });

  try {
    const result = await (async () => {
      if (!navigates) await assertOnUi(page, state);
      const value = await action(page, state);
      await assertOnUi(page, state);
      return value;
    })().catch(async (error) => {
      const url = page.url();
      if (url !== 'about:blank' && !onUi(url, state.ui.url)) {
        await page.goto('about:blank').catch(() => {});
      }
      error.context = {
        url,
        consoleErrors,
        httpErrors,
        errorsBeforeCommand: betweenCommands,
      };
      throw error;
    });
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    return {
      ok: true,
      ...result,
      url: page.url(),
      title: await page.title(),
      viewport,
      consoleErrors,
      httpErrors,
      errorsBeforeCommand: betweenCommands,
    };
  } finally {
    await closeOtherTabs(page);
    const at = new Date().toISOString();
    const lines = [
      ...markBetween(betweenCommands, at),
      ...consoleErrors.map((text) => ({ at, kind: 'console', text })),
      ...httpErrors.map((text) => ({ at, kind: 'http', text })),
    ];
    for (const line of lines) appendFileSync(CONSOLE_FILE, `${redact(JSON.stringify(line))}\n`);
    await page.evaluate(collectErrorsBetweenCommands).catch(() => {});
    await browser.close();
  }
}

export const onUi = (url, uiUrl) => url !== 'about:blank' && sameOrigin(url, uiUrl);

async function closeOtherTabs(page) {
  for (const other of page.context().pages()) {
    if (other !== page) await other.close().catch(() => {});
  }
}

async function assertOnUi(page, state) {
  if (onUi(page.url(), state.ui.url)) return;
  const left = page.url() === 'about:blank' ? 'a blank page' : new URL(page.url()).origin;
  await page.goto('about:blank').catch(() => {});
  throw new CliError(
    `the page is on ${left}, not ${state.ui.url}; it is now blank`,
    "open a path of this worktree's UI"
  );
}

async function connect(state) {
  const { chromium } = await import('playwright');
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${state.browser.cdpPort}`);
  const page = browser
    .contexts()[0]
    .pages()
    .find((p) => !p.url().startsWith('devtools:'));
  return { browser, page };
}

const drainErrors = (page) =>
  page.evaluate(() => window.__verifyErrors?.splice(0) ?? []).catch(() => []);

const markBetween = (errors, at) => errors.map((e) => ({ at, ...e, between: true }));

export const consoleEntries = (logText, pending, at) => [
  ...logText
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l)),
  ...markBetween(pending, at),
];

async function pendingPageErrors(state) {
  if (!alive(state.browser.pid)) return [];
  const { browser, page } = await connect(state);
  try {
    return page ? await drainErrors(page) : [];
  } finally {
    await browser.close();
  }
}

function collectErrorsBetweenCommands() {
  if (window.__verifyErrors) {
    window.__verifyErrors.splice(0);
    return;
  }
  const errors = [];
  window.__verifyErrors = errors;
  const push = (kind, text) => errors.push({ kind, text: String(text).slice(0, 300) });
  window.addEventListener('error', (e) => push('console', `pageerror: ${e.message}`));
  window.addEventListener('unhandledrejection', (e) => push('console', `pageerror: ${e.reason}`));
  const original = console.error;
  console.error = (...parts) => {
    push('console', parts.map(String).join(' '));
    original.apply(console, parts);
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.responseStatus >= 400) push('http', `${entry.responseStatus} ${entry.name}`);
    }
  }).observe({ type: 'resource' });
}

async function waitForStableLayout(page) {
  return page
    .waitForFunction(
      () => {
        const signature = [...document.querySelectorAll('body *')]
          .slice(0, 4000)
          .filter((el) => el.getAnimations().length === 0)
          .map((el) => {
            const r = el.getBoundingClientRect();
            return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
          })
          .join('|');
        const stable = signature === window.__verifyLayout;
        window.__verifyLayout = signature;
        return stable;
      },
      undefined,
      { polling: 250, timeout: 5000 }
    )
    .then(
      () => true,
      () => false
    );
}

async function settle(page) {
  const idle = await page
    .waitForLoadState('networkidle', { timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(300);
  return idle;
}

async function target(page, candidates, what, { nth }) {
  const locator = candidates.filter({ visible: true });
  const appeared = await locator
    .first()
    .waitFor({ timeout: 10_000 })
    .then(
      () => true,
      () => false
    );
  const count = appeared ? await locator.count() : 0;
  if (count === 0)
    throw new CliError(
      `no ${what} on ${page.url()}`,
      'run snapshot to see the roles and names on the page'
    );
  if (count > 1 && nth === undefined) {
    throw new CliError(`${count} matches for ${what}`, 'add --nth <i> (0-based), or --exact');
  }
  return locator.nth(nthWithin(count, nth, what));
}

export function nthWithin(count, nth = 0, what = 'the target') {
  if (nth >= count) {
    throw new CliError(
      `--nth ${nth} is past the ${count} matches for ${what}`,
      `use 0 to ${count - 1}`
    );
  }
  return nth;
}

export function evidenceFile(dir, { name = 'verify', width, prefix = '' }) {
  if (!SAFE_NAME.test(name)) {
    throw new CliError(
      `--name "${name}" is not a plain file name`,
      'use letters, digits, - and _ only, e.g. --name bookings'
    );
  }
  return resolve(dir, `${prefix}${name}${width ? `-${width}` : ''}.png`);
}

export function prEvidenceDir(evidenceRoot, pr, head) {
  if (!existsSync(evidenceRoot)) {
    throw new CliError(
      `no kame-ops evidence folder at ${evidenceRoot}`,
      'drop --pr to write to the repo evidence root'
    );
  }
  return resolve(evidenceRoot, `kame-space-${pr}`, head.slice(0, 12));
}

function evidencePath({ file, pr, name, width }) {
  if (file) {
    const path = resolve(process.cwd(), file);
    if (insideDir(ROOT, path)) {
      throw new CliError(
        `${path} is inside the worktree; media is never committed`,
        'drop the path (durable evidence root) or pass --pr <n>'
      );
    }
    return path;
  }
  if (pr !== undefined) {
    const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
    if (dirty.trim()) {
      throw new CliError(
        '--pr evidence must show the committed HEAD, and the worktree has uncommitted changes',
        'commit and push first, or drop --pr'
      );
    }
    return evidenceFile(prEvidenceDir(KAME_OPS_EVIDENCE, pr, gitHead()), { name, width });
  }
  const root = execFileSync('bash', [resolve(ROOT, 'scripts/dev/local-evidence.sh'), 'path'], {
    encoding: 'utf8',
  }).trim();
  return evidenceFile(resolve(root, 'verify-kame-space'), {
    name,
    width,
    prefix: `${new Date().toISOString().replace(/[:.]/g, '-')}-`,
  });
}

async function run({ command, args, flags }) {
  switch (command) {
    case 'up':
      return up(flags);
    case 'down':
      return down();
    case 'doctor':
      return doctor();
    case 'open':
      return withPage(
        flags.width,
        async (page, state) => {
          if (!sameOrigin(args.path, state.ui.url)) {
            throw new CliError(
              `open only drives ${state.ui.url}`,
              'pass a path such as /properties/kame-home'
            );
          }
          const res = await page.goto(new URL(args.path, state.ui.url).href, {
            waitUntil: 'domcontentloaded',
          });
          return { status: res?.status() ?? null, settled: await settle(page) };
        },
        { navigates: true }
      );
    case 'snapshot':
      return withPage(flags.width, async (page) => ({
        snapshot: await page.locator('body').ariaSnapshot(),
      }));
    case 'screenshot':
      return withPage(flags.width, async (page) => {
        const path = evidencePath({ ...flags, file: args.file });
        mkdirSync(dirname(path), { recursive: true });
        const stable = await waitForStableLayout(page);
        await page.screenshot({ path, fullPage: Boolean(flags.full), animations: 'disabled' });
        return { file: path, stable };
      });
    case 'click':
      return withPage(undefined, async (page) => {
        const el = await target(
          page,
          page.getByRole(args.role, { name: args.name, exact: flags.exact }),
          `${args.role} "${args.name}"`,
          flags
        );
        await el.click();
        return { clicked: `${args.role} "${args.name}"`, settled: await settle(page) };
      });
    case 'fill':
      return withPage(undefined, async (page) => {
        let by = 'label';
        let locator = page.getByLabel(args.label, { exact: flags.exact });
        if ((await locator.count()) === 0) {
          const byPlaceholder = page.getByPlaceholder(args.label, { exact: flags.exact });
          if ((await byPlaceholder.count()) > 0) {
            by = 'placeholder';
            locator = byPlaceholder;
          }
        }
        const el = await target(page, locator, `field "${args.label}"`, flags);
        await el.fill(args.text);
        return { filled: args.label, by };
      });
    case 'press':
      return withPage(undefined, async (page) => {
        await page.keyboard.press(args.keys);
        return { pressed: args.keys, settled: await settle(page) };
      });
    case 'wait-settle':
      return withPage(undefined, async (page) => ({ settled: await settle(page) }));
    case 'console': {
      const state = readState();
      await assertUiOurs(state);
      const entries = consoleEntries(
        readFileSync(CONSOLE_FILE, 'utf8'),
        await pendingPageErrors(state),
        new Date().toISOString()
      );
      writeFileSync(
        CONSOLE_FILE,
        flags.clear ? '' : entries.map((e) => `${redact(JSON.stringify(e))}\n`).join('')
      );
      return { ok: true, entries };
    }
    case 'login': {
      const user = USERS[args.user];
      if (!user)
        throw new CliError(
          `unknown test user "${args.user}"`,
          `use one of: ${Object.keys(USERS).join(', ')}`
        );
      return withPage(
        undefined,
        async (page, state) => {
          const loginUrl = new URL(user.page, state.ui.url).href;
          await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
          await page.evaluate(() => {
            for (const key of Object.keys(localStorage))
              if (key.startsWith('sb-')) localStorage.removeItem(key);
          });
          await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
          const button = page.getByRole('button', { name: user.button });
          const shown = await button.waitFor({ timeout: 20_000 }).then(
            () => true,
            () => false
          );
          if (!shown) {
            throw new CliError(
              `"${user.button}" is not on ${user.page}`,
              'it only renders on a Vite dev server; run doctor'
            );
          }
          const as = ((await button.getAttribute('title')) ?? '').replace(/^Sign in as /, '');
          await button.click();
          const left = await page
            .waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 20_000 })
            .then(
              () => true,
              () => false
            );
          if (!left)
            throw new CliError(
              `still on ${page.url()} after signing in as ${as}`,
              'run `bun run seed:local`, then doctor'
            );
          return { user: args.user, as, settled: await settle(page) };
        },
        { navigates: true }
      );
    }
  }
}

export const emit = (text, code) =>
  process.stdout.write(`${redact(text)}\n`, () => process.exit(code));

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    emit(JSON.stringify({ ok: false, error: error.message, hint: 'run --help' }), 2);
    return;
  }
  if (parsed.command === 'help') {
    process.stdout.write(`${helpText()}\n`);
    return;
  }
  try {
    const result = await run(parsed);
    emit(JSON.stringify({ command: parsed.command, ...result }, null, 2), result.ok ? 0 : 1);
  } catch (error) {
    emit(
      JSON.stringify(
        {
          ok: false,
          command: parsed.command,
          error: error.message,
          hint: error.hint ?? null,
          ...error.context,
        },
        null,
        2
      ),
      1
    );
  }
}

const entry = process.argv[1];
if (entry && existsSync(entry) && import.meta.url === pathToFileURL(realpathSync(entry)).href) {
  await main();
}
