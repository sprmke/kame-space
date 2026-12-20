---
title: 'Host onboarding refine: only the listing details we need now'
stage: in-progress
status: in-progress
tags: [workflow, planned, onboarding, setup-guide, property-settings, listing, ux, research]
updated: 2026-12-21
---

# Host onboarding refine: only the listing details we need now

> **Revised 2026-12-21 (execute-plan):** audited against `origin/develop`.
>
> - Max guests is derived from the unit type everywhere (Property Settings locks it), so onboarding
>   shows the capacity instead of a separate counter.
> - The Setup Guide pricing step is already a Required "review and continue" step, so the "confirm
>   your rates" item and its migration are dropped.
> - Guest-facing contact comes from the Team page (`guestContactInfo.ts`), not `settings.contact*`,
>   so the contact fix is to carry the signup name and phone into the owner's team contact.
> - The guest form's 5-guest cap is tied to 5 fixed guest columns, so it moves to its own issue.
> - Added a fix: Azure's max adults range (6) rejects its own 2-bedroom unit type (8 adults).

## Goal

Close the real gaps between Kame Space onboarding and what Booking.com, Agoda, Airbnb, Vrbo and
the PMS tools ask, **without** making the first run longer. A new host still goes from sign up to
their dashboard in about 3 minutes.

Scope is the **necessary** fields only: each one fixes a problem today or is something every
platform asks and guests rely on. Everything else from the research is under
[Later](#later-not-in-this-plan) with a reason.

## Short version: what hosts will see

**Onboarding, step 2 (Hosting), per property**

- **Unit type**: one tap (Studio, 1 bedroom, 2 bedroom for Azure North). The capacity line under
  it ("Up to 4 guests · 1 bedroom · 1 bathroom") fills in from the unit type.
- **Also listed on** (optional): Airbnb, Agoda, Booking.com, Facebook, Nowhere yet.

**Onboarding, step 3 (Verify), per organization**

- **One checkbox** before Finish: "I agree to the Terms and I have the right to rent out this
  listing."

**Onboarding, all steps**

- **Progress is kept on this device**: a reload or a closed tab no longer loses steps 1 and 2.

**Property Settings and the Setup Guide basics step, per property**

- **Beds**: a count per bed type (single, double, queen, king, sofa bed, bunk bed, floor
  mattress). Shown on the listing page and used by the AI receptionist.
- **Also listed on**: the same answer as onboarding, editable later. When a calendar channel is
  picked, the Setup Guide pricing step reminds the host to block dates sold elsewhere.

**Fixed behind the scenes**

- The first property gets the same defaults (check-in times, capacity, location, address) as
  **Add property**.
- The name and phone typed at signup become the host contact guests see in emails and the
  receptionist (today guests get the Google name and no phone until the host edits Team).
- Azure 2-bedroom units can be saved (the capacity range now covers the unit type).

## Decisions

| #   | Item                              | Decision                                                                                                                                                                                                                              |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Terms and right-to-rent checkbox  | **Yes.** Required in the UI on step 3. Recorded server-side once per organization: `{ version, acceptedAt, acceptedBy }`. Version is the server's `TERMS_VERSION` (equal to `LEGAL_LAST_UPDATED`, parity-tested), never the client's. |
| D2  | Building rules                    | **Later.** Needs the multi-residence decoupling.                                                                                                                                                                                      |
| D3  | Residence picker                  | **Later.** Onboarding stays locked to Azure North.                                                                                                                                                                                    |
| D4  | Guests included in the rate       | **Later.** Money and quotes.                                                                                                                                                                                                          |
| D5  | Airbnb listing import             | **No-go** until a terms review.                                                                                                                                                                                                       |
| D6  | Migration                         | **None.** Every new value is a JSONB key on an existing row.                                                                                                                                                                          |
| D7  | Where "Also listed on" lives      | **Per property** (`properties.settings.listedOn`).                                                                                                                                                                                    |
| D8  | Max guests                        | **Derived from the unit type** (as Property Settings already does). No separate counter.                                                                                                                                              |
| D9  | Booking rules                     | **Later**, own plan.                                                                                                                                                                                                                  |
| D10 | Confirm starter rates             | **Dropped.** The Setup Guide pricing step already requires an explicit Continue.                                                                                                                                                      |
| D11 | Contact after onboarding          | Signup name and phone are written to the owner's `organization_members` contact row (the Team source of truth). No new settings card. Owner rows never count as seats.                                                                |
| D12 | Guest form 5-guest cap            | **Separate issue** (`dev-review`): raising it needs more guest columns, PDF and GAF changes.                                                                                                                                          |
| D13 | Unit type trust                   | The server resolves the unit type from the residence catalog (`mergeUnitTypes`) and writes capacity from it; clients cannot send capacity numbers through onboarding.                                                                 |
| D14 | Terms for clients on an old build | The server records acceptance when sent but does not reject without it yet: `develop` deploys functions to production while the UI on `main` does not send the flag. Strict check after the UI ships: #842.                           |
| D15 | Channel ids                       | `airbnb`, `agoda`, `booking`, `facebook`. `[]` = Nowhere yet, `null` = never asked. Calendar channels: Airbnb, Agoda, Booking.com.                                                                                                    |
| D16 | Bed rules                         | Up to 7 entries, one per type, count 1 to 10, total up to 30. `null` = not set (listing shows no bed line). Prefill from unit type is shown, not stored, until a save.                                                                |

## Where each piece of information lives

| Information      | Level        | Storage                                                                       | New?                   | Edited in                             |
| ---------------- | ------------ | ----------------------------------------------------------------------------- | ---------------------- | ------------------------------------- |
| Unit type        | Property     | `properties.settings.unitTypeId` (+ derived bedrooms, bathrooms, capacity)    | Existing, asked sooner | Property Settings → Property details  |
| Also listed on   | Property     | `properties.settings.listedOn: ListingChannelId[] \| null`                    | **New key**            | Property Settings → Property details  |
| Beds             | Property     | `properties.settings.beds: { type, count }[] \| null`                         | **New key**            | Property Settings → Property details  |
| Terms acceptance | Organization | `organizations.settings.termsAcceptance: { version, acceptedAt, acceptedBy }` | **New key**            | Not editable (written once at signup) |
| Host contact     | Organization | `organization_members` owner row (`display_name`, `contact_phone`)            | Existing, now seeded   | Team page (owner row)                 |
| Onboarding draft | User, device | `localStorage` key `kame.onboardingDraft.v1.<userId>`                         | New, client only       | Not shown in settings                 |

Property-level answers are written to the property being created, never to the org. **Add
property** gains the same unit type and Also listed on fields, so both create paths store the same
shape.

## Inputs reviewed

### Screenshots (47, Desktop, 2026-11-17 3:54:09 AM to 4:22:49 AM)

Not copied into the repo: several show the owner's legal name, date of birth, phone and email.

| Time range         | Platform                                          | What it shows                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 3:54:09 to 3:55:28 | Agoda Homes (8-step stepper with **Save & exit**) | Location with map, amenity tiles, rooms and rates (room type, size, occupancy stepper, earliest check-in date), photos, name with counter, check-in window, cancellation presets, profile, terms |
| 4:01:38 to 4:02:45 | Booking.com registration                          | Parking, breakfast, top facilities, channel manager yes/no, address with pin, languages spoken                                                                                                   |
| 4:03:30 to 4:08:41 | Booking.com                                       | House rules (smoking, children, parties, pets yes/upon request/no, check-in and check-out windows), the 4-card registration hub                                                                  |
| 4:08:12 to 4:09:43 | Booking.com unit                                  | Unit type, **bed counters by type**, max guests, infants outside the count, size, bathroom items, amenities, view                                                                                |
| 4:10:35 to 4:12:48 | Booking.com pricing                               | Price per night with a market range, commission, new-listing discount, cancellation presets, price per group size, child prices                                                                  |
| 4:13:31 to 4:18:36 | Booking.com final steps                           | Payments, invoicing, partner verification, **licence and terms attestation**, calendar opening, **iCal import per channel**                                                                      |
| 4:22:49            | Booking.com                                       | iCal import filled with an Airbnb feed                                                                                                                                                           |

### Competitor research

Airbnb, Booking.com, Agoda Homes, Vrbo, Hospitable, OwnerRez, Guesty Lite, Lodgify, Hostaway,
Smoobu.

- **Asked almost everywhere at sign up:** property type, guests and beds, a base rate, terms.
- **Usually deferred:** fees, discounts, booking window, lead time, languages, check-in method.
- **Best friction reducers:** save and resume, preset choices, defaults with opt-out, a checklist.

## Current state (verified in code, 2026-12-21)

| Area            | Today                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/onboarding`   | `OnboardingPage.tsx`, 3 steps. Residence locked to Azure North. No unit type, no terms acceptance.                                                                        |
| Progress saving | **None.** A reload loses steps 1 and 2 (the leave prompt only warns).                                                                                                     |
| First property  | **Bug:** `create-organization` inserts it without `defaultPropertySettingsForResidence()`, the location seed, `address` or `max_guests`, and seeds without the residence. |
| Org settings    | `create-organization` writes `settings` wholesale right after insert.                                                                                                     |
| Host contact    | Guests see the Team contact (`guestContactInfo.ts`). Signup name and phone go only to `organizations.settings`, which nothing guest-facing reads.                         |
| Capacity        | Property Settings derives bedrooms, bathrooms, max adults and children from the unit type (read-only fields). Azure range caps adults at 6; its 2-bedroom type has 8.     |
| Pricing step    | Setup Guide `property.pricing` is Required and completes only on an explicit Continue.                                                                                    |
| Guest form cap  | `MAX_GUESTS = 5`, matching 5 guest column sets in `guest_submissions`.                                                                                                    |
| Beds            | Not modeled.                                                                                                                                                              |
| Terms           | `/terms` exists (`LEGAL_LAST_UPDATED`); no acceptance recorded.                                                                                                           |

## Target experience

### `/onboarding` (still 3 steps)

**Step 2, Hosting.** Under the property name in the property card:

```
Unit type        [Studio] [1 bedroom] [2 bedroom]     chips from the residence catalog
                 Up to 5 guests · 1 bedroom · 1 bathroom
Also listed on   [Airbnb] [Agoda] [Booking.com] [Facebook] [Nowhere yet]     optional
```

- Unit type is required for a property and preselected to the first catalog entry, so it costs
  nothing unless the unit differs.
- "Nowhere yet" clears the others; any channel clears "Nowhere yet". No pick = `null`.
- Parking-only hosts do not see these rows.

**Step 3, Verify.** The checkbox sits above Finish once the verification form is open. Finish stays
disabled until it is ticked. The Terms link opens in the legal sheet, so the form keeps its state.

**Progress on this device.**

- Steps 1 and 2 answers (org name, contact, host modes, rights, contract end, property name,
  tower, unit, unit type, Also listed on, parking tower, level, slot) saved on change, debounced.
- Never saved: files, live capture, the checkbox, the step 3 state.
- Restored on return with a "Progress restored" toast and a **Start over** action; the host lands
  on the step they reached (max step 2).
- Cleared on Finish, Start over, expiry (7 days) or a version change. Restored values re-run the
  existing availability checks, which mark any taken name or unit.

### Property Settings → Property details

- **Beds**: a "Beds" row with a summary ("1 queen bed · 1 sofa bed" or "Not set") and a Manage
  button opening a sheet (bottom sheet on phone) with a counter per type, prefilled from the unit
  type when not set, and a "Sleeps about N" hint when it is under max guests.
- **Also listed on**: the same chips as onboarding.
- Both save through the existing details save path, guarded by the existing unsaved-changes guard.

### Setup Guide

- **Basics** embeds Property details, so Beds and Also listed on appear there with no new step.
  Neither is Required; existing hosts get no new red dot.
- **Pricing**: when `listedOn` has a calendar channel, a one-line note above the rates: "You also
  list on Airbnb. Block dates you sell there so guests can't double book." with a link to Pricing.

### Listing page and AI

- Listing page summary adds the bed line when beds are set.
- Guest receptionist, voice receptionist and inbox AI capacity answers add the bed line.

## Edge cases

- Existing properties: `beds` and `listedOn` are null. No listing change, no new completion issue.
- Unknown `unitTypeId` from a client: server falls back to residence defaults and stores no unit
  type (the details card then asks for it, as today).
- `create-organization` retry: the client reuses the created tenant (`createdTenantRef`), so terms
  and contact are written once.
- Owner already has an `organization_members` row (should not happen on a new org): upsert on
  `(organization_id, user_id)` keeps one row; owner rows are excluded from seat counts.
- Draft from another account on a shared device: key includes the user id.
- Draft restored after the unit or name is taken: existing availability checks block Continue.
- Corrupt or old draft JSON: ignored and removed.
- Beds payload with unknown types, zero counts, duplicates or totals over 30: rejected by the
  server validator; the client normalizer merges duplicates and drops zeros before sending.
- `listedOn` with unknown ids: rejected server-side.
- Team members without `settings.propertyDetails:edit` see Beds and Also listed on read-only; the
  server maps both keys to that permission.
- `copy-property-settings`: `beds` copies with the property details group; `listedOn` does not
  copy (it is about that unit).
- 375 px: chips wrap, 44 px targets, beds editor as a bottom sheet.

## Phases

### Phase 0: Fixes

- [x] `create-organization` seeds the first property like `create-property`.
- [x] Owner contact row from signup name and phone; settings merge instead of overwrite.
- [x] Azure max adults range covers its unit types.
- [x] Issue for the 5-guest cap (D12): [#837](https://github.com/sprmke/kame-space/issues/837).

**Acceptance:** `bun run test:edge` (new `_shared` tests), `bun run type-check`.

### Phase 1: Shared model

- [x] `_shared/propertyListingDetails.ts` + client mirror: channel and bed ids, normalizers,
      validators, labels, unit-type bed prefill, summary line.
- [x] `update-property` validates `beds` and `listedOn`; permission map entries.

**Acceptance:** Deno and Vitest unit tests, parity test.

### Phase 2: Onboarding

- [x] Unit type chips + capacity line; Also listed on; written through `create-organization`.
- [x] Terms checkbox + server-side `termsAcceptance`.
- [x] Progress on this device.
- [x] Add property: unit type + Also listed on through `create-property`.

**Acceptance:** Vitest (draft helper), Playwright mocked onboarding spec, type-check, lint.

### Phase 3: Settings, Setup Guide, listing

- [x] Property details: Beds + Also listed on.
- [x] Setup Guide pricing note.
- [x] Public property DTO `beds`; listing page line; AI capacity answers.

**Acceptance:** Vitest, `bun run ci:quality`, screenshots at 375 and 1280.

### Phase 4: Docs

- [x] Route guides (`onboarding.md`, `org/property/settings.md`, `org/setup-guide.md`), FAQ +
      Host-facing knowledge, `PROJECT.md`, `overview.md`; `check:support-content`,
      `check:ai-knowledge-coverage`.

## Verification results (2026-12-21, branch `feat/host-onboarding-listing-details`)

| Gate                                                                                 | Result                                                          |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `bun run type-check`                                                                 | pass                                                            |
| `bun run lint`                                                                       | pass (0 errors; warnings in touched files predate this branch)  |
| `bun run check:filenames`                                                            | pass                                                            |
| Vitest node (`vitest run`)                                                           | pass, 972 files, 6934 tests                                     |
| Vitest DOM (`vitest.dom.config.ts`)                                                  | pass, 25 files, 169 tests                                       |
| `bun run test:edge`                                                                  | pass, 2327 tests                                                |
| `bun run test:edge:handlers`                                                         | pass, 1523 tests                                                |
| `deno check` create-organization, create-property, get-public-property               | pass                                                            |
| `deno check` update-property                                                         | fail, pre-existing on develop (`nextSettings`), tracked in #798 |
| Playwright `@ci`: onboarding smoke, live verification, new listing, beds settings    | pass (16 tests)                                                 |
| `bun run build` (PWA precache budget)                                                | pass                                                            |
| `check:support-content`, `check:ai-knowledge-coverage`, `test:support-content`       | pass                                                            |
| Manual 375 / 768 / 1280: onboarding steps 2 and 3, Add property, details, beds sheet | pass (bottom sheets on phone, 44 px targets, chips wrap)        |

Execution decisions:

| Decision                      | Choice                                                                                       | Why                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Empty unit type list          | `useResidenceUnitTypes` falls back to the built-in catalog when the endpoint returns no list | An empty response rendered an empty Unit type group                    |
| `getByLabel('Unit')` in specs | Made exact in `newListing*.spec.ts`                                                          | "Unit type" also matched                                               |
| Inbox AI capacity line        | "N bed" became "N bedroom", plus a "Beds:" line                                              | The old word was the bedroom count; next to real beds it read wrong    |
| Owner contact on failure      | Logged, does not roll back the org                                                           | It only pre-fills the guest-facing contact; Team page can set it later |

## Later (not in this plan)

| Item                                                                          | Why later                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------------ |
| Guest form above 5 guests                                                     | Needs schema, PDF and GAF changes (D12)          |
| Booking rules: min/max nights, advance notice, booking window, open-from      | Changes booking validation (D9)                  |
| Guests included in the rate                                                   | Money and quote changes (D4)                     |
| Building rules and residence picker                                           | Need multi-residence decoupling (D2, D3)         |
| Structured house rules, size, view, latest check-in, check-in method, parking | Existing fields cover the essentials             |
| Languages, market price range, AI description, name suggestion                | Polish                                           |
| Airbnb listing import                                                         | Terms risk (D5)                                  |
| DOT accreditation, mayor's permit, BIR TIN                                    | Optional trust data; a badge needs a review flow |
| Asking existing orgs to accept the terms                                      | Needs a non-blocking prompt design               |

**Rejected:** star rating, hotel services, unit counts, shared bathrooms, child prices by age,
commission field, accidental-booking protection, payment at property, invoicing, owner date of
birth and nationality, country/currency/timezone selectors.

## Cross-cutting

- Plans / RBAC: no new gates; new keys map to `settings.propertyDetails:edit`.
- Activity log: `org.created` metadata gains `terms_version`; property settings saves already log
  `property.updated` with field names. No new event types.
- Observability: `onboarding_step_completed` unchanged; `org_created` gains `unit_type_selected`
  and `listed_on_count` (no personal data).
- Rollback: revert the PR; new JSONB keys are ignored by old code.

## Success measures

- Onboarding completion rate does not drop; median time grows by at most 20 s.
- Fewer "how many beds" guest questions answered with "not listed".
- New hosts' emails show the phone they typed at signup.
