# Host dashboard

The first screen a host sees after signing in: the property dashboard with period metrics, a needs-attention list
and a booking calendar. The org dashboard rolls up every property and parking in the org.

## Sub-features

- Property dashboard: `/org/kame-homes/property/kame-home` (heading "Dashboard").
- Period picker: buttons "Previous period", "<Month Year>", "Next period".
- Key metrics region: Total Revenue, Nights booked, Occupancy Rate, Average Nightly Rate.
- Needs attention region: links such as "Pending review <n>", "Awaiting documents <n>", "Unpaid guest balance <n>".
- Calendar: day buttons named "<Month d, yyyy> – <bookings>", tabs "Name" and "Price".
- "View Property" opens the public property page in a new tab.
- Org dashboard: `/org/kame-homes/dashboard`.
- Navigation: sidebar "Main menu" (desktop) or bottom nav "Admin" with "More" (phone).

## How to get to it (user POV)

Sign in as a host; the app lands on the property dashboard. From anywhere in the host app, click "Dashboard" in
the sidebar or bottom nav. The workspace switcher ("Switch workspace: ...") moves between the property, the
parking and the org.

## Driving it with control.mjs

Preconditions: `up`, `doctor` all `ok`, `node $C login owner`.

| Action                        | Command                                                       | Proof                                                                                      |
| ----------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Open the property dashboard   | `node $C open /org/kame-homes/property/kame-home`             | title `Monaco 2604 - Dashboard`; `snapshot` has region "Key metrics" and "Needs attention" |
| Change the period             | `node $C click button "Next period"`                          | `url` query `from=`/`to=` moves one month; the month button name changes                   |
| Follow a needs-attention link | `node $C click link "Pending review" `                        | `url` is `/bookings?status=PENDING_REVIEW...`; bookings table lists only Pending Review    |
| Org dashboard                 | `node $C open /org/kame-homes/dashboard`                      | title `Kame Space - Dashboard`                                                             |
| Phone layout                  | `node $C open /org/kame-homes/property/kame-home --width 375` | `snapshot` has navigation "Admin" (bottom nav) and no horizontal scroll in the screenshot  |
| Evidence                      | `node $C screenshot --pr <n> --name dashboard`                | PNG in the evidence folder                                                                 |

## Gotchas

- Seed dates are relative to today, so metric values and counts change daily. Assert that the regions and links
  exist and lead to the right filtered list, not exact numbers.
- Link names include the count ("Pending review 5"); `click link "Pending review"` matches by substring. Add
  `--exact` only with the full name.
