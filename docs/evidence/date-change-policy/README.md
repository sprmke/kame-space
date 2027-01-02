# Date change policy: before and after evidence

Screenshots captured with the mocked Playwright harnesses on 2026-12-06.

- **before**: the `develop` build (`b4e0222f4`) served on port 4180.
- **after**: this branch.

The 12 JPEGs live in the `agent-evidence` GitHub release, not in git. They are
linked from the [#652 comment](https://github.com/sprmke/kame-space/pull/652#issuecomment-7452907791).
Every shot runs with mocked edge functions, so no production data is shown.

| Screen                          | Frame (width x height)                     |
| ------------------------------- | ------------------------------------------ |
| Property Settings, Manage sheet | 1280 x 720                                 |
| Booking detail                  | 486 x 420 panel after, 1280 x 720 before   |
| Bookings list                   | 1280 x 720                                 |
| Trip page                       | 1280 full-page before, 534 x 213 row after |
| Cancel sheet (phone)            | 375 x 812                                  |
| Trip change sheet, review step  | 1280 x 720 (desktop)                       |
| Settings sheet (phone)          | 375 x 812                                  |

Regenerate with:

```bash
npx playwright test e2e/features/date-change/screenshots.after.spec.ts --project=chromium
# before: check out develop at b4e0222f4 in a worktree, serve it on 4180, then
PLAYWRIGHT_PORT=4180 npx playwright test e2e/features/date-change/screenshots.before.spec.ts --project=chromium
```
