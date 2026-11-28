# Telegram default templates — critique and changes

Factory defaults only (Reset in the Notifications UI). Existing saved DB templates are
unchanged until a host taps Reset.

## Critique (before)

| Module                | Problems                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Operations            | Bare `{{booking_link}}` URLs in every body; Title Case noise; status line redundant with booking state; “Process the refund now” tutor copy |
| Staff                 | Guest balance irrelevant for cleaners; “night/s / pax” jargon; long Taglish-ish deep-clean essay; decor/pets jammed on one line             |
| Marketing             | Taglish (“Pa up… Salamuch”); “huge discount” hype; not bookable-date focused                                                                |
| Chat                  | Property/source/guest as labeled essays; trailing conversation URL duplicates the CTA                                                       |
| Finance / Maintenance | Wordy “Reminder” titles; amount/category on separate padded lines                                                                           |
| Parking               | One-line stubs with almost no guest or amount context; no CTA                                                                               |

## Changes (after)

| Module      | Format                                                                            | CTA                                              |
| ----------- | --------------------------------------------------------------------------------- | ------------------------------------------------ |
| Operations  | Short title + guest · phone + dates + nights/guests + source; no URL in body      | **Open booking** inline button                   |
| Staff       | Stay summary without balance; compact decor/pets/requests; bullet deep-clean list | None (no booking deep link for staff chat)       |
| Marketing   | Plain availability copy; “Message to book.”                                       | None (broadcast channel)                         |
| Chat        | Source line + guest + message; no conversation URL in body                        | **Reply in Inbox**                               |
| Finance     | Payment due + label + amount · category + due countdown + notes                   | None                                             |
| Maintenance | Maintenance due + label + category + due countdown + notes                        | None                                             |
| Parking     | Structured request/paid/cancel/expired/endorsement with guest and slot context    | **Open booking** when a booking deep link exists |

## Screenshots

- Before: `before-*.png`, `fixture-before.html`
- After: `after-*.png`, `after.html`
