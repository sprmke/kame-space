# Bookings table

The host's list of property bookings with status summary cards, search, filters, sorting and three views (table,
card, calendar). Each row opens the booking detail page, where the host runs the booking workflow.

## Sub-features

- List: `/org/kame-homes/property/kame-home/bookings` (heading "Bookings").
- Summary cards: "Action Required", "Pending Docs", "Confirmed Stays", "History" (each a button that filters).
- Toolbar "Booking filters": button "Filter by status", button "More booking filters", searchbox "Search bookings",
  "Sort bookings: ...", combobox "Items per page", "Choose booking view: ...".
- Rows: link with the guest name, status cell, stay dates, pax, flags (parking, pets), amount, "Open chat with <guest>".
- Phone (375): card view; each booking is a button "Open booking for <guest>, <email>".
- Detail: `/org/kame-homes/property/kame-home/bookings/<id>`, title `Monaco 2604 - Booking: <guest>`.
- "Import" and "New booking" actions.

## How to get to it (user POV)

Sign in as the host, then click "Bookings" in the sidebar (desktop) or bottom nav (phone). The dashboard's
needs-attention links open it pre-filtered.

## Driving it with control.mjs

Preconditions: `up`, `doctor` all `ok`, `node $C login owner`.

| Action                   | Command                                                                                 | Proof                                                                       |
| ------------------------ | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Open the list            | `node $C open /org/kame-homes/property/kame-home/bookings`                              | title `Monaco 2604 - Bookings`; `snapshot` has a `table` with seeded rows   |
| Search by guest          | `node $C fill "Search bookings" "Tomas"`, then `wait-settle`                            | `url` gains `q=Tomas`; `snapshot` rows all contain "Tomas"                  |
| Clear the search         | `node $C click button "Clear search" --nth 0` (two match until #726 is fixed)           | `q=` leaves the `url`; all rows return                                      |
| Open a booking (desktop) | `node $C click link "Tomas Tan"`                                                        | `url` is `/bookings/5eed1000-...`, title `Monaco 2604 - Booking: Tomas Tan` |
| Open a booking (phone)   | `--width 375` on `open`, then `click button "Open booking for Tomas Tan"`               | same detail `url` and title                                                 |
| Evidence                 | `node $C screenshot --pr <n> --name bookings --width <w>` for 375, 390, 768, 1024, 1440 | five PNGs in the evidence folder                                            |

Verified end to end on Dec 15, 2026: login owner, open, search "Tomas", open the detail at 375, screenshot at 1280.
The five-width evidence loop (375, 390, 768, 1024, 1440) is not yet driven on seed data.

## Gotchas

- The list defaults to the current month (`from=`/`to=`). A seeded guest outside this month needs "Next period"
  or "Previous period" first.
- The search box exists twice (desktop and phone layouts); `fill` skips the hidden one.
- Seeded guest names are stable; their dates move with today. "Tomas Tan" (`guest.demo@example.com`) is the
  booking near today.
