# B11 remainder: archive and delete lifecycle, contract renewal and expiry

**Status: done.** Lane L. Picks up the two B11 items that the first run ([`b11.md`](./b11.md)) could not run
live because the shared Docker stack died. Run 2026-12-20 from 21:35 UTC (5:35 AM Manila, Dec 21) against the
shared local stack. Edge functions and the Vite UI were served from the campaign worktree at `665665f88`; every
file this run exercised (`supabase/migrations`, `_shared/propertyLifecycle.ts`, `_shared/contractExpiryCron.ts`,
`_shared/orgAuth.ts`, `_shared/planEntitlements.ts`, `update-property`, `ui/src/features/dashboard/org`) is
identical to `origin/develop` `02a50cfd7`.

Persona: the same two-business host from B11, now retiring a unit they no longer manage, and watching a sublease
on another unit run out. A Full Access team member helps run both units.

## Fixture

The local DB had been reset since the first B11 run, so the old `qa-b11-*` fixture was gone. Built a fresh one.

| Item         | Value                                                                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Host (owner) | `qa-b11r-host` (Gmail QA plus address, local auth user, password sign-in)                                                                                                                                                                                                     |
| Member       | `qa-b11r-member` (Gmail QA plus address), property member with the 95-permission Full Access set (includes `settings.listingStatus:edit`)                                                                                                                                     |
| Org          | `qa-b11r-retire-stays` ("[QA-B11R] Retire Stays"), from the real `create-organization`; a Business (`pro`) subscription row inserted in the local DB                                                                                                                          |
| Listings     | From the real `create-property` (each covered on the subscription): `qa-b11r-archive-studio` (Monaco 3311, owner rights), `qa-b11r-expiry-loft` (Monaco 3312, sublessee, contract end moved during the run), `qa-b11r-sibling-suite` (Monaco 3313, sublessee, end 2027-06-30) |
| Approval     | Listing authorization set to `approved` and listings set `ACTIVE` in the local DB (stands in for super-admin approval)                                                                                                                                                        |
| Extra data   | One `PENDING_REVIEW` booking (guest "Quinn Retire") cloned onto Sibling Suite; one iCal import feed and an enabled iCal export on Archive Studio                                                                                                                              |

The seeded `kame-home` was never touched. Before running the contract cron (it scans every listing in the DB) I
checked that only my two sublessee listings were in scope: `kame-home` is `owner` and the seeded parking has no
rights set, so the cron skips both.

Browser: Playwright Chromium at 1280x900 (and 375x812 for the lock screen) against a Vite dev server on port 5231,
signed in by writing the local session into storage. Evidence (not committed):
`kame-ops/state/evidence/launch-qa/b11r/`.

Cron note: the HTTP `contract-expiry-cron` returns 401 on this stack (its secret gate is fail-closed and I did not
read the local env file), so I ran the same exported `runContractExpiryCron()` with Deno, passing only the local API
URL and the well-known local service key on the command line. Same code path, minus the HTTP gate. Email cannot
leave the local stack (`RESEND_API_KEY` is unset), so email delivery was not checked.

## 1. Archive

**What I did.** Read the impact for Sibling Suite (one open booking) and tried to archive it as the owner. Then
opened Archive Studio's Settings, used **Listing status → Archive**, read the confirm sheet, confirmed. Checked the
DB, eight public surfaces, the member's access (API and UI), and the org pages.

**What I saw.**

- **Pre-check works.** Archiving Sibling Suite returned 409 `ARCHIVE_BLOCKED` "Finish or cancel these bookings
  first." with Quinn Retire's booking listed. The impact read matched (`blockingCount 1`, `deleteBlockers.bookings 1`).
- **Archive works.** Archive Studio became `INACTIVE` / `archived` with `archived_at` and `archived_by` set, the iCal
  feed and export were turned off, the subscription slot was removed, and the activity log got `property.archived`
  and `billing.property_uncovered`. Settings shows an `ARCHIVED` badge with Restore and Compare options.
- **Gone from every public surface.** Positive control first: while live, the listing appeared on all eight
  (`get-public-property` 200, `list-public-properties`, `search-listings`, `search-suggestions`, `public-sitemap`
  base and both parts, `get-public-host`), and `ical-export` returned 200. After archive: `get-public-property` 404,
  absent from the other seven, `public_listing_search` row gone, `ical-export` 410 Gone (as the plan says).
- **The confirm sheet** is clear on guests, sync and billing, but does not say what happens to the team. That turned
  out to matter (next point).
- **The team member is locked out, not read-only (QA-B11R-04).** Archive unslots the listing from the subscription,
  the seat reconcile then marks the member `inactive` + `plan_limited`, and every permissioned call returns 403
  "Access restricted": view (`property-lifecycle` GET, `list-bookings`) and **Restore**. In the app the member sees
  "Access paused. Your seat was paused after a plan limit or downgrade. Ask the owner to upgrade or free a seat."
  The org is on Business with free seats, so the stated cause is wrong. Plan decision D4 says archived is read-only
  for members, and `orgAuth.ts:381-393` deliberately keeps `settings.listingStatus:edit` open so a member can undo an
  archive; the seat release makes both unreachable.
- **Org pages count it inconsistently (QA-B11R-06).** The Properties list hides archived by default (pick
  "Archived" in the status filter to see it), but its "Total properties" card says 3 above a list of 2. The org
  Dashboard says "Total Properties 3" and lists the archived listing first under Properties Performance with no
  badge. Analytics says "2 of 2 listings". The workspace switcher gets it right (grouped under "ARCHIVED").

## 2. Restore, then delete

**What I did.** Restored Archive Studio as the owner, checked side effects, archived it again, then deleted it from
Settings (typed-name confirm). Snapshotted every DB table that references the listing id before and after.

**What I saw.**

- **Restore works.** Back to live, slot re-covered (`billing.property_covered`), member re-activated, feeds left off
  as the plan intends, and back on every public surface.
- **Delete works.** Owner-only button, typed-name confirm, `DELETE delete-property` 200, toast "Property deleted",
  lands on Properties with 2 listings.
- **Gone everywhere it should be.** Before delete, 15 tables referenced the id (members, custom roles, Telegram
  settings, app settings, calendar feed/export/reads, billing events, activity). After: only `activity_log` keeps it
  (the intended audit trail, including `property.deleted`); billing events stay with `property_id` set to null (FK is
  `ON DELETE SET NULL`); no storage objects. All eight public surfaces absent, `get-public-property` 404,
  `ical-export` 404. Not in the org Properties list, org Bookings, or the switcher. The member's org list is empty
  (`/org` sends them to onboarding). **No deleted listing reachable anywhere: no P1 here.**
- **Old link copy (QA-B11R-05).** Opening the deleted listing's old dashboard or booking URL as the org **owner**
  shows "No property access. You don't have access to this property." It is handled (no crash, no loop) but tells
  the owner the wrong reason.
- **Delete confirm copy (QA-B11R-07).** The dialog says "Only for a property with no records" and "Removes the
  profile, media, and linked records", but does not list what goes (team access, iCal feed, settings), which the
  plan (section 4.4) promised.
- Removed-member email could not be checked (no Resend key locally).

## 3. Contract renewal and expiry

**What I did.** Expiry Loft is a sublessee listing. Set its contract end to Dec 21 + 15 days, ran the cron twice,
then moved the end date to today (T+0) and ran it twice, then to 5 days ago (T+5). At each step checked the DB,
public surfaces, the owner's and member's screens, and what Restore does. Finally archived the locked listing to
test the plan's edge cases 9 and 13.

**What I saw.**

- **Host is warned beforehand, in the app.** At T−15 the owner gets a "Contract renewal reminder" modal: "Your hosting
  contract for QA B11R Expiry Loft ends on January 5, 2027 (15 days left)…", with **Submit renewal contract** and
  **Dismiss**. It is owner-only and shows once per login on any page of the org (it also appeared over another
  listing's Settings, by design). The cron recorded `t_minus_15` once; the second run sent nothing.
- **Listing goes offline at expiry.** At T+0 the cron set Expiry Loft `INACTIVE` / `contract_lapsed`, recorded
  `t_plus_0_archived` once, left Sibling Suite untouched, and the listing left every public surface. The owner sees
  "Contract expired. Renewal required … You have 5 days to renew or request consideration before access is locked",
  with Submit renewal contract, Request consideration and Dismiss. Owner and member both see a "Suspended. Offline
  until the contract issue is resolved." banner on the listing dashboard.
- **But one click puts it back live (QA-B11R-02).** In the same Settings card, beside "Offline until the contract
  issue is resolved", there is a **Restore** button. The lifecycle API lists `restore` as allowed with no activation
  block, and a **non-owner member** restored it (POST `restore` → 200, listing `ACTIVE`). It was back on the public
  page and in search at once, and the cron will not take it down again until T+5 because `t_plus_0_archived` is
  already marked. New bookings are still refused at submit ("only available until 2026-12-21"), so guests find a
  live listing they cannot book. The plan says `canHostActivate` is false for `contract_lapsed`
  (`docs/workflow/in-progress/property-archive-and-delete-lifecycle.md:189`); `evaluateHostActivation`
  (`_shared/propertyLifecycle.ts:136-172`) only blocks once the T+5 lock is set.
- **T+5 lock holds for the owner, not for members (QA-B11R-03).** The cron set `accessLockedAt` and
  `t_plus_5_locked`; Restore now returns 409 for both owner and member. The owner gets a non-dismissible "Listing
  access locked" dialog on that listing. The member gets **no lock at all**: the full dashboard, with only the
  Suspended banner at 1280 and not even that at 375. The API does not check the lock either (`list-bookings` 200 for
  the member). The manual (Flow G: "All members see lock screen … Member: contact owner") and the phase B plan
  ("locked gate for all listing members") say otherwise; the only lock UI left is the owner-only renewal provider.
- **Edge cases that hold.** Archiving the locked listing worked, Restore on it returned 409 "This listing contract has
  ended" (edge case 9), and with its notice markers cleared the cron skipped it entirely (edge case 13: no status
  change, no notices).
- **Seen again, B1106 (#753).** T−7 and T−1 never fire if the cron misses their exact day (confirmed by the date
  jump). New detail for that item: when `RESEND_API_KEY` or `RESEND_FROM_EMAIL` is unset,
  `sendContractLifecycleNoticeEmail` returns without error, so the cron marks the milestone sent and never retries
  (seen here: "RESEND missing - skip", then `t_minus_15` recorded).

## 4. Found on the way: renaming a listing fails

While checking whether a member could edit the locked listing, `update-property` returned 500 "Failed to update
property". The edge log says `column reference "family" is ambiguous`. Renaming the **live** Sibling Suite as the
**owner** fails the same way, in the API and in Settings (type a new Property Name, Save, toast "Failed to update
property"). Cause: `record_listing_slug_change()` declares `family text := TG_ARGV[0]` and then runs
`DELETE … WHERE family = family`, which PL/pgSQL rejects (`plpgsql.variable_conflict = error`). A rename always
reallocates the slug, so the `AFTER UPDATE OF slug` trigger fires and the whole update rolls back. The same function
is the trigger on `properties`, `parkings` and `developments`. A plain slug change in a rolled-back transaction
reproduces it. (QA-B11R-01)

## Bug list

| ID         | Sev | Title                                                                                                         | Dedupe             |
| ---------- | --- | ------------------------------------------------------------------------------------------------------------- | ------------------ |
| QA-B11R-01 | P1  | Renaming any listing fails: the slug-redirect trigger errors with "column reference family is ambiguous"      | none               |
| QA-B11R-02 | P2  | A listing taken offline for an ended contract can be restored to live by the owner or a member during grace   | none               |
| QA-B11R-03 | P2  | The T+5 contract lock does not lock team members (no member gate, no API check, no banner at 375)             | none               |
| QA-B11R-04 | P2  | Archiving locks team members out entirely and blames a plan limit, instead of read-only                       | related #820, #823 |
| QA-B11R-05 | P3  | A deleted listing's old link tells the org owner they have no access                                          | none               |
| QA-B11R-06 | P3  | Archived listings still count on the org Dashboard and the Properties total, but not in the list or Analytics | none               |
| QA-B11R-07 | P3  | Archive and delete confirms skip what happens to the team and what delete removes                             | none               |
| QA-B11R-08 | P3  | `/org/:orgSlug` with no sub-page renders an empty dashboard shell                                             | none               |

Counts: **P0 0, P1 1, P2 3, P3 4.** Seen again and not re-filed: QA-ORG-B1106 on #753 (new detail above), #803
("Maximum update depth exceeded" on new org pages). Dedupe: searched `known-index.json` and GitHub (open and
closed) for slug/rename/ambiguous, archive/delete/restore/seat/plan-limited, contract/expiry/lapse/lock/renewal,
"Access paused" and blank org pages. #820 item 3 (archived banner hidden from members without `settings:view`) and
#823 (paid reactivation leaves members paused) are near QA-B11R-04 but are different causes.

What went well: archive's booking pre-check, automation shut-off and unslot; archived and deleted listings vanish
from every public surface; delete leaves no orphan rows beyond the audit log; the switcher groups archived
listings; restore re-checks activation and re-covers billing; the expiry cron is idempotent, takes only the expiring
listing offline, warns the owner in the app at T−15 and T+0, locks the owner at T+5, and leaves archived listings
alone.

## Not done

| Item                                                                                                       | Status                                                                  |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Email delivery (pre-expiry, T+0, T+5, removed-member on delete)                                            | **not run**: `RESEND_API_KEY` unset locally                             |
| Consideration submit, super-admin grant/deny/changes, grant expiry, full renew (manual flows C to F, H, I) | not run: outside this brief's two items                                 |
| Parking leg of the contract lifecycle                                                                      | not run                                                                 |
| Grace modal re-opening after a full refresh (manual Flow B step 5)                                         | not run                                                                 |
| Archive blockers other than `PENDING_REVIEW` (in-house, SD refund, open refund, race)                      | not run                                                                 |
| Member delete attempt                                                                                      | not run cleanly: the member was already seat-paused by the archive      |
| Copy-settings target list with an archived listing                                                         | partial: the archived listing is offered (and pre-selected) as a source |
| 375 px for archive/delete sheets; 768 and 1024 px                                                          | not run (375 checked for the T+5 lock only)                             |
| QA-B11R-01 on production                                                                                   | not run (lane L only)                                                   |
| Second-provider verification of QA-B11R-01 (P1)                                                            | owed                                                                    |

## Cleanup list (all local, nothing on production)

| Kind         | Objects                                                                                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth users   | `qa-b11r-host`, `qa-b11r-member` (Gmail QA plus addresses)                                                                                                                                |
| Org          | `qa-b11r-retire-stays` (`e7a0f430-09c6-4bd5-9a6c-f40d87a88447`), plus the inserted Business `org_subscriptions` row `e1a08171-b9a2-4816-aace-8d5b87f9d36f`                                |
| Listings     | `qa-b11r-expiry-loft` (now archived, contract ended 2026-12-16, locked), `qa-b11r-sibling-suite` (live). `qa-b11r-archive-studio` was deleted by the test; its `activity_log` rows remain |
| Team         | `qa-b11r-member` as a property member of Expiry Loft (the Archive Studio membership was removed by the delete)                                                                            |
| Booking      | 1 `guest_submissions` row `0b7f46f0-21e7-470d-9493-15fa61cd34d5` (Quinn Retire, `PENDING_REVIEW`) on Sibling Suite                                                                        |
| Local server | Vite on port 5231 (stopped)                                                                                                                                                               |

The booking blocks a listing delete (foreign key RESTRICT), so delete that `guest_submissions` row first, then the
org (owner `delete-organization`, or SQL on the local DB), then the two auth users.
