# Guest booking form

The booking request a guest fills in for a property: five steps (Guest, Stay, Parking, Pets, Payment), then
"Submit guest form". A submitted request appears in the host's bookings table as Pending Review.

## Sub-features

- Form: `/properties/kame-home/form`, heading "Guest Advise Form", navigation "Form steps".
- Guest step: Full Name, Email Address, Phone Number, Address, Nationality, guests with name, age and Valid ID.
- Stay step: check-in and check-out date pickers (buttons named `MM/DD/YYYY`), times, notes, "How did you find
  us?", voucher choices.
- Parking and Pets steps.
- Payment step: payment breakdown, host payment accounts, "Downpayment receipt", cancellation policy checkbox.
- Dev-only "Developer controls" on the Payment step: "Save data to database", "Save image assets to Supabase
  Storage", "Send email", "Generate New Data".
- Draft restore toast: "Continue where you left off?" with "Restore".

## How to get to it (user POV)

From the property page `/properties/kame-home`, choose to book. A signed-out guest gets the "Log in or sign up"
dialog first.

## Driving it with control.mjs

Preconditions: `up`, `doctor` all `ok`, `node $C login guest`. On a dev server the form arrives pre-filled with
sample data.

| Action                      | Command                                                                                                                                                  | Proof                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Open the form               | `node $C open /properties/kame-home/form`                                                                                                                | title `Monaco 2604 - Book`; `snapshot` heading "Guest" step       |
| Next step                   | `node $C click button "Continue" --exact`                                                                                                                | `snapshot` heading changes: Stay, Parking, Pets, Payment          |
| Pick open dates (Stay step) | `click button "<MM/DD/YYYY>"` (the check-in), `click button "Go to the Next Month"` twice, `click button "<Weekday, Month dth, yyyy>"` on an enabled day | the two date buttons show the new dates; disabled days are booked |
| Stop real email             | `node $C snapshot`; only if checkbox "Send email" shows `[checked]`, `node $C click checkbox "Send email"`                                               | `snapshot` shows checkbox "Send email" without `[checked]`        |
| Accept the policy           | `node $C click checkbox "I agree to the cancellation policy"`                                                                                            | button "Submit guest form" is no longer `[disabled]`              |
| Submit                      | `node $C click button "Submit guest form"`                                                                                                               | the success page loads and `consoleErrors` is empty               |
| Side effect                 | `login owner`, `open /org/kame-homes/property/kame-home/bookings`, `fill "Search bookings" "<full name>"`                                                | the new request is listed as Pending Review                       |

## Gotchas

- **Submit currently fails locally** with `Failed to process form data: IDENTITY_HASH_PEPPER is required`: the
  shared local functions env lacks that secret (https://github.com/sprmke/kame-space/issues/724). Until it is set,
  the journey stops at Submit; drive the steps and report the failure, do not skip it.
- The sample data picks random dates that often overlap seeded bookings (`DATES_BLOCKED: Selected dates are
unavailable.`). Pick enabled days two months out in the date picker.
- Always make sure "Send email" is unchecked before submitting from an agent run; `click` toggles it, so check the
  snapshot first (a restored draft may already have it off).
- A submit writes a booking to the local database. `bun run seed:refresh` resets the seed.
