---
name: verify-kame-space
description: Launch Kame Space locally on seed data, drive it like a user and capture proof (accessibility snapshot, screenshot, console and HTTP errors) that a UI or flow change works. Use before calling any UI, route or user-flow change done, when a PR needs screenshots, or when asked to "verify in the app", "drive the app" or "prove it works".
---

# Verify Kame Space

Prove a change on the real app, not just in tests. One CLI, `control.mjs`, starts this worktree's UI against the
shared **local** Supabase stack and drives a headless browser. Every command prints one JSON object; when `ok` is
false it carries a `hint` that says what to do.

```bash
C=.agents/skills/verify-kame-space/control.mjs   # run from the worktree root
node $C --help
```

Automated checks still come first: `bun run ci:quality` (skill `verify`). This skill covers what they cannot see.
Where each feature lives and how to prove it: [features/README.md](features/README.md).

## Launch

Needs the shared local stack (Docker Supabase on `:54321`, seed loaded). It is shared by every worktree and
`control.mjs` never starts, stops or restarts it. If it is down, start it once with `./dev.sh` in a terminal you keep
open (or ask Mike); `bun run db:reset` loads the canonical seed (`docs/guides/testing/local-seed-data.md`).

```bash
node $C up            # reuse this worktree's running Vite (Orca "UI" tab), else start one
node $C up --fresh    # always start our own Vite on a free port (5200-5299)
node $C up --theme dark
```

`up` is ready when it prints `"ok": true` with `ui.url`. It:

- reuses this worktree's Vite on its sticky port (`.local/vite-port`) only when it listens and its served API is
  local; otherwise (or with `--fresh`) starts `vite --host 127.0.0.1 --port <free> --strictPort` in `ui/` with the
  API forced to `http://127.0.0.1:54321`, so it never drives a hosted or production project (`reuseSkipped` says
  why it did not reuse). Every later command checks a reused UI is still local;
- starts headless Chromium (the repo's Playwright build) with its own profile, 1440x900, and the app theme set to
  `--theme` (the same setting the in-app theme toggle saves);
- writes `.local/verify-kame-space/state.json` (PIDs, ports, HEAD) in this worktree only, so two worktrees run side
  by side without touching each other.

Run again while up, it returns the running instance (`alreadyUp`); `--fresh` or a different `--port` then refuses
with "run down, then up again" instead of being ignored. While an `up` is still starting, `down` refuses ("wait for it
to finish"); it only clears the claim of an `up` that died.

## Doctor

```bash
node $C doctor
```

Leaves application data unchanged; `seed-owner-signs-in` does one password sign-in against local Auth, which
creates local authentication state (a session). Answers "is this instance worth driving". Each check has `ok`, `detail` and, when it fails, `hint`:

| Check                 | Passes when                                                                      |
| --------------------- | -------------------------------------------------------------------------------- |
| `ui-owner`            | the UI listener is ours (in our Vite's process group, or cwd in this worktree)   |
| `ui-answers`          | the UI URL returns 200                                                           |
| `head`                | always; notes when HEAD moved since `up` (Vite serves live source)               |
| `api-is-local`        | the app the UI serves points at `127.0.0.1` / `localhost` only                   |
| `stack`               | `http://127.0.0.1:54321/functions/v1/get-health` returns 200                     |
| `seed-owner-signs-in` | `seed-owner@example.com` signs in against local Auth (else `bun run seed:local`) |
| `browser`             | our Chromium is alive and answers on its debugging port                          |

If any check fails, follow its `hint`; for a UI problem that is usually `down` then `up --fresh`.

## Drive

The browser keeps one tab between commands, so state (sign-in, filled fields, open dialogs) carries over.

```bash
node $C login owner                       # or: guest. Uses the real login page's local test-account button
node $C open /org/kame-homes/property/kame-home/bookings
node $C snapshot                          # accessibility tree: the roles and names to use below
node $C click button "Essential only"     # dismiss the cookie banner once per run
node $C fill "Search bookings" "Tomas"
node $C click link "Tomas Tan"
node $C press Enter
node $C wait-settle
node $C open / --width 375                # phone layout; the width is saved and reused until you pass another
```

- Handles are ARIA roles and accessible names, labels, placeholders and routes. Never coordinates.
- Ambiguous match: add `--nth <i>` (0-based); `--exact` narrows by the full name. Hidden responsive twins are skipped.
- A value that starts with `-` goes after `--`: `node $C fill -- "Notes" "-h"`.
- Every drive command returns `url`, `title`, `viewport`, the `consoleErrors` and `httpErrors` seen during it, and
  `errorsBeforeCommand` (console errors, page errors and 4xx/5xx responses on the same page since the last command).
  `node $C console` lists all of them since `up`, including errors still waiting on the page (`--clear` resets
  both). A failed command still returns its `url` and these error lists next to `error` and `hint`. Errors on a page that was replaced between
  commands are not seen.
- Every printed reply and `console.jsonl` hide token-like query and fragment values (`token`, `access_token`, `code`,
  `key`, `secret`, `password`, `sig` and similar) as `[redacted]`, and any JWT as `[redacted-jwt]`. Tokens inside a URL
  path are not hidden.
- `--width` takes 320 to 3840 and `--port` 1 to 65535. `screenshot` takes a file path or `--pr <n>`, not both.
- `open` only drives this worktree's UI; it refuses any other origin. When a click or redirect leaves that origin,
  the command fails (even when the action itself failed) and the page is set to `about:blank`; every other tab or popup
  (even one on the UI origin) is closed at the end of the command, so commands always drive the one main tab. Only `open`, `login` and `up` run from a page that is blank or
  off the UI; every other command refuses until you `open` a path.
- Test users: `owner` = `seed-owner@example.com` (org owner, platform super admin), `guest` = `guest.demo@example.com`.
  `login` signs out the previous seeded session first.

## Evidence

```bash
for w in 375 390 768 1024 1440; do
  node $C open <path> --width $w   # reload at each width so touch detection matches it
  node $C screenshot --pr <n> --name bookings --width $w
done
~/Projects/personal-projects/kame-ops/bin/st-agent evidence upload <pr url>
```

`--pr` writes to `~/Projects/personal-projects/kame-ops/state/evidence/kame-space-<n>/<HEAD 12>/`, where
`st-agent evidence upload` finds it (commit and push first so HEAD is the PR head); without that folder, or with uncommitted changes in the worktree, `--pr` stops
and says to drop it. `--name` is a plain file name: letters, digits, `-` and `_`. Without `--pr` files go to the
repo's durable local evidence root (`bun run evidence:path`, outside the worktree) under `verify-kame-space/`; a
positional path writes exactly there and must be outside the worktree. Never commit media to the branch
(`.cursor/rules/local-evidence.mdc`). `screenshot` waits until the layout stops moving (up to 5s) and reports
`stable`; when it is `false`, take the shot again before using it.
A layout change needs all five widths: 375 (iPhone SE), 390 (iPhone 15), 768 (iPad), 1024 (laptop, where the
shell switches to the sidebar) and 1440 (desktop), as `.cursor/rules/mobile-responsive.mdc` requires. Without
`--width` pages open at 1440. Each width uses its device height (375x667, 390x844, 768x1024, 1024x768, 1440x900);
below 1024 (phones and the 768 iPad) the page also gets mobile emulation and touch (`pointer: coarse`, `hover: none`,
five touch points) while each command runs. Pass the same `--width` on `open`, as in the loop above, so the page
loads as a touch document (`ontouchstart`).

Proof standards:

- Drive the real user path: the same buttons, links and forms a user touches. No test-only endpoints, no setting
  state from code.
- Capture the action and the resulting state: the snapshot or screenshot after the click, not only before.
- Check side effects where the feature has one: the row in the host's bookings table, the status change, the
  toast. Show `consoleErrors` and `httpErrors` are empty, or explain each.
- Seed data and test accounts only, in screenshots too.
- For UI work also check what `.cursor/rules/mobile-responsive.mdc` and `ui-ux-pro-max` ask: no horizontal scroll,
  touch targets of at least 44px on phones, a visible focus ring when you `press Tab`, readable contrast in both
  themes (`up --theme dark`), and the loading, empty, error and disabled states the change touches.
- When seed data or the local env lacks what a journey needs, the journey fails. Record the reason in the feature
  file's Gotchas and open an issue; never weaken the journey to make it pass.

## Cleanup

```bash
node $C down
```

Stops only what this worktree's `up` started, by recorded PID: our Chromium, and our Vite unless it was reused. The
shared Supabase stack, other worktrees' servers and a reused Orca UI tab keep running. It deletes the browser
profile and the state file, and keeps the evidence and the logs. Run `down` after every
failed try too. `down` with nothing running is a no-op.
