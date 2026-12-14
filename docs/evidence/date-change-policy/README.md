# Date change policy: before and after evidence

Screenshots captured with the mocked Playwright harnesses on 2026-12-06.

- **before**: the `develop` build (`b4e0222f4`) served on port 4180.
- **after**: this branch.

Every shot runs with mocked edge functions, so no production data is shown. The
year in some trip mock data is earlier than today, which is why the card can show
a 2026 deadline.

| Screen                          | Before                      | After                       |
| ------------------------------- | --------------------------- | --------------------------- |
| Property Settings, Manage sheet | `settings-before.jpg`       | `settings-after.jpg`        |
| Booking detail                  | `booking-detail-before.jpg` | `booking-detail-after.jpg`  |
| Bookings list                   | `bookings-list-before.jpg`  | `bookings-list-after.jpg`   |
| Trip page                       | `trip-before.jpg`           | `trip-after.jpg`            |
| Cancel sheet (phone)            | `cancel-before.jpg`         | `cancel-after.jpg`          |
| Trip change sheet, review step  | n/a (new)                   | `trip-review-after.jpg`     |
| Settings sheet (phone)          | n/a (layout changed)        | `settings-mobile-after.jpg` |

Regenerate with:

```bash
npx playwright test e2e/features/date-change/screenshots.after.spec.ts --project=chromium
# before: check out develop in a worktree, serve it on 4180, then
PLAYWRIGHT_PORT=4180 npx playwright test e2e/features/date-change/screenshots.before.spec.ts --project=chromium
```
