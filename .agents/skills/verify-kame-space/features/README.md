# Kame Space feature map

How to reach each user-facing feature and how to prove it works with `control.mjs`. Read [../SKILL.md](../SKILL.md)
first. Add a file here when you verify a feature that is not mapped yet; keep the same four sections.

## Baseline preconditions

- The shared local stack is healthy and seeded: `node $C doctor` is all `ok` (`C=.agents/skills/verify-kame-space/control.mjs`).
- Canonical seed only (`docs/guides/testing/local-seed-data.md`): org `kame-homes`, property `kame-home`
  (Monaco 2604), parking `monaco-level-2-slot-27`, Business plan. Do not invent slugs.
- Seed dates are relative to today, so booking dates and counts move day to day. Prove behavior by names, statuses
  and routes, not by a fixed date.

## Driving conventions

- Start each run with `up`, `doctor`, then `login <user>` if the feature needs one. End with `down`.
- The cookie banner shows once per fresh browser profile: `node $C click button "Essential only"`.
- Run `snapshot` before guessing a name. Phone (375, 390), tablet (768), laptop (1024) and desktop (1440) layouts
  differ: tables become cards, the sidebar becomes a bottom nav below 1024. Check all five for layout changes.

## Proof rules

Drive the real user path, capture the action and the resulting state, check the side effect, and keep
`consoleErrors` and `httpErrors` empty or explained. A journey the seed or local env cannot complete fails, with the
reason in Gotchas.

## Features

- [Sign-in](sign-in.md): host and guest login pages, local test accounts.
- [Host dashboard](host-dashboard.md): property and org dashboards, metrics, needs-attention links, calendar.
- [Bookings table](bookings-table.md): the host bookings list, search, filters, booking detail.
- [Guest booking form](guest-booking-form.md): the five-step booking request a guest submits.
