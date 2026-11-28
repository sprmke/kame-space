# Screenshots

Portfolio images for the root [README](../../README.md). Captured from the local stack at 1440×900, light theme, after signing in with the seeded accounts.

| File                      | View                              |
| ------------------------- | --------------------------------- |
| `logo.png`                | App icon                          |
| `landing-hero.png`        | Guest home and search             |
| `property-listing.png`    | Listing detail                    |
| `property-calendar.png`   | Guest availability calendar       |
| `guest-form.png`          | Guest Advise Form, steps 1 to 5   |
| `guest-portal.png`        | Guest portal, stay messages       |
| `for-hosts.png`           | Host marketing landing            |
| `pricing.png`             | Public host plans                 |
| `sign-in.png`             | Host sign-in                      |
| `host-dashboard.png`      | Property dashboard                |
| `host-bookings.png`       | Bookings table                    |
| `host-board.png`          | Bookings kanban board             |
| `host-booking-detail.png` | Booking workflow detail           |
| `host-pricing.png`        | Pricing and availability calendar |
| `host-finance.png`        | Finance overview and ledger       |
| `host-analytics.png`      | Analytics overview                |
| `host-marketing.png`      | Marketing Studio themes           |
| `host-org-dashboard.png`  | Organization dashboard            |
| `admin-console.png`       | Super admin platform overview     |

## Regenerate

Each capture needs a running local stack (`./dev.sh`) with the canonical seed data.

```bash
bun run seed:local
bun run seed:attach-admin
bun run ui                       # prints the sticky Vite port
node scripts/dev/capture-readme-local.mjs http://127.0.0.1:<port>
```

The script signs in with the seeded local owner and guest test accounts, which the UI only offers in dev. It writes every file above except `logo.png`, plus `host-messages.png` and `host-team.png`, which the root README does not use yet.

Public guest pages can also be captured from production when the deployed build matches the branch:

```bash
bun scripts/dev/capture-readme-screenshots.mjs
bun scripts/dev/capture-readme-extra.mjs
```
