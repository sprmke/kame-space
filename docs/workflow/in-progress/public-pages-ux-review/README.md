---
title: 'Public Pages UI/UX review and fixes'
status: active
tags: [ux, ui, public-pages, property, review, qa, e2e, mobile, responsive, guest]
updated: 2026-12-15
---

# Public Pages UI/UX review and fixes

Deep review of the property **Public Pages** module (gallery, three page editors, both copy
pickers) and the guest pages it links to, then a remediation pass on the findings. Every
changed surface has a matched before/after pair under the **local evidence** store
(`bun run evidence:path` → `…/.local-evidence/docs/workflow/in-progress/public-pages-ux-review/`),
captured from the same spec against the same fixtures. Media is not committed to git.

| Surface                 | Route                                                                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Gallery                 | `/org/:orgSlug/property/:propertySlug/public-pages`                                                                                    |
| Property editor         | `/org/:orgSlug/property/:propertySlug/public-pages/listing/edit`                                                                       |
| Stay Guide editor       | `/org/:orgSlug/property/:propertySlug/public-pages/stay-guide/edit`                                                                    |
| Showcase editor         | `/org/:orgSlug/property/:propertySlug/public-pages/showcase/edit`                                                                      |
| Guest pages it links to | `/properties/:slug`, `/showcase`, `/calendar`, `/form`, `/messages`, `/sd-form`, `/guest-review`, `/stay-guide?preview=1`, `/parkings` |

Reviewed with `impeccable` (context + critique), `frontend-design`, `design-taste-frontend`,
`mobile-responsive`, `accessibility`, `human-copy`, `minimal-ui-copy` and
`skeleton-loaders`, against `DESIGN.md` and the
[Public Pages route guide](../../../guides/routes/org/property/public-pages.md).

## Repo state

| Item        | Value                                                                                 |
| ----------- | ------------------------------------------------------------------------------------- |
| Base        | `origin/develop` `b9f5c735a`, branched as `feat/public-pages-ux-fixes`                |
| Synced      | 2026-11-30. Rebased from the pre-sync tree (15 commits behind); module code unchanged |
| App         | Headless Chromium against two worktrees: base `5192` (before) and fix `5191` (after)  |
| Fixtures    | `ui/e2e/features/dashboard/public-pages/shared/publicPagesHarness.ts`                 |
| Viewports   | 375×812, 390×844, 768×1024, 1024×800, 1440×960 (gallery + both editors + pickers)     |
| Screenshots | 20 before + 20 after (local: `before/` · `after/` under evidence root)                |
| Comparisons | 18 side-by-side pairs (local: `comparisons/` under evidence root)                     |
| Tests       | 11 `@ci` behaviour tests, 2 new unit tests, 3 guest-state captures                    |
| Console     | 0 page errors on every captured surface                                               |

## What the sync changed

The module itself had not moved since the review (`custom-pages/`, `page-editor/`,
`propertyGuestPublicPages.ts` and `StyleSection.tsx` are byte-identical to the review base).
What did move:

| Area              | Change                                                                                   | Effect on the findings                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Guest link errors | `GuestLinkUnavailable` now carries title, body and recovery actions, and SD Form uses it | **F-05 confirmed live**: Guest Review was the one page still printing a bare sentence. Fixed by using the same component. |
| Mobile chrome     | `BottomTabBar`, `MobileBrandHero`, `MobileChoiceSheet`, `ResponsiveOverflowMenu` updated | Nothing retired; screenshots re-taken so the evidence matches today's chrome.                                             |
| Plans / sidebar   | The plan card and `Finish setup` row changed                                             | Cosmetic in the captures only.                                                                                            |

Nothing from the original review was retired by the sync. Two findings from the first pass
were **already handled before this pass** and are recorded here so they are not re-filed:

| Retired                                | Why                                                                                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest Messages login wall has no close | `GuestAuthModal` is `dismissible` by default and renders a close control; the Nov-24 capture caught it mid-mount. Re-checked at 390 with a fresh session: dismissible. |
| Dates dialog "no dismissal on phone"   | Swipe-down and backdrop both dismiss; the missing affordance was the weak secondary action, which F-10 fixes.                                                          |

## Findings and disposition

**Fixed** = changed in this pass. **Retired** = no longer true on the rebased tree.
**Deferred** = reviewed, deliberately left, with the reason.

| ID   | Finding                                                                                                                               | Disposition                                                                                                                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | At 1024 the 3-column grid gave each card 188px of content while its two buttons needed 227px, so `Open page` painted outside the card | **Fixed** — grid goes 3-up at `xl`, labels truncate as a second guard. Regression test at 1024.                                                                                                                                                                                    |
| F-02 | At 390 the editor heading collapsed to **0px** and `Open page` clipped 21px past the viewport                                         | **Fixed** — Copy link / Open page collapse into one `···` sheet below `lg`; title keeps its space. Regression test at 390.                                                                                                                                                         |
| F-03 | Stay Guide editor crashed to the error boundary when the preview payload had no `sections`                                            | **Fixed** — `sections ?? []`, plus a validated payload at the guest boundary.                                                                                                                                                                                                      |
| F-04 | `/parkings` card showed the browser's broken-image glyph and white-on-white title when the photo failed                               | **Fixed** — `MarketingImage` swaps a fully broken image for a labelled placeholder.                                                                                                                                                                                                |
| F-05 | Guest Review's missing-booking state was a bare sentence with no action                                                               | **Fixed** — uses the shared `GuestLinkUnavailable` (title, reason, Back to home).                                                                                                                                                                                                  |
| F-06 | Gallery previews were flat grey slabs for 4–12s with no page shape                                                                    | **Fixed** — page-shaped skeleton (nav band, hero, text rows) instead of one pulse block.                                                                                                                                                                                           |
| F-07 | `Find parking` copy described stay-scoped search while the link is the plain marketplace                                              | **Fixed** — "Browse parking near this property on the Kame Space marketplace."                                                                                                                                                                                                     |
| F-08 | Stay Guide copy leaked the internal status name `ready-for-checkin`                                                                   | **Fixed** — "House rules and check-in details for guests who have booked."                                                                                                                                                                                                         |
| F-09 | Dates picker showed next-month days as normal enabled dates                                                                           | **Fixed** — `showOutsideDays={false}`.                                                                                                                                                                                                                                             |
| F-10 | Dates picker put a disabled primary above a whisper-quiet "Without dates"                                                             | **Fixed** — one primary whose label says what it does ("Copy without dates" → "Copy link").                                                                                                                                                                                        |
| F-11 | Copy sheet rows read as navigation, not copy                                                                                          | **Fixed** — each row carries a trailing copy glyph.                                                                                                                                                                                                                                |
| F-12 | Booking picker focused its close button on open                                                                                       | **Fixed** — focus moves to the list body, so the stays are announced.                                                                                                                                                                                                              |
| F-13 | Photo removal was one tap with no confirm and no undo                                                                                 | **Fixed** — `AlertDialog` ("deleted from the listing and cannot be undone").                                                                                                                                                                                                       |
| F-14 | Anonymous Stay Guide preview was a dead end ("Sign in… / View your trips", no chrome)                                                 | **Fixed** — branded card with title, reason, **Back to property** and **View your trips**.                                                                                                                                                                                         |
| F-15 | Messages share link opened a login sheet with no close                                                                                | **Retired** — dismissible today.                                                                                                                                                                                                                                                   |
| F-16 | Two stacked titles per editor, and the Property subtitle described the gallery                                                        | **Fixed** — Property editor title is now "Property page" with an editor-scoped subtitle.                                                                                                                                                                                           |
| F-17 | Six template thumbnails read as one template                                                                                          | **Deferred** — the six templates share a photo and scale; differentiating them is a template redesign, not a UI fix. Labels raised to 11px and the thumbs are inert so selection is unambiguous.                                                                                   |
| F-18 | Showcase sections looked empty without a map                                                                                          | **Fixed (part)** — map falls back to a named address card; amenity cells carry a check mark so the grid reads as included items. The reviews card layout is unchanged.                                                                                                             |
| F-19 | Listing map was a decorative gradient with a pin and no address                                                                       | **Fixed (part)** — the placeholder now names the address. The 403 case is a Google key restriction, not a UI defect.                                                                                                                                                               |
| F-20 | Showcase gallery and review dots were 6–8px targets                                                                                   | **Fixed** — 24px hit areas around the same visual dots, on the gallery, reviews and section rail.                                                                                                                                                                                  |
| F-21 | `Copy links` trigger was 36px tall                                                                                                    | **Fixed** — `min-h-[44px]`.                                                                                                                                                                                                                                                        |
| F-22 | Card previews cut mid-content                                                                                                         | **Fixed** — bottom fade so the crop reads as an excerpt.                                                                                                                                                                                                                           |
| F-23 | Descriptions clamp mid-sentence at 1024                                                                                               | **Mitigated** — 2-up at 1024 gives each card 331px, so the clamp rarely triggers.                                                                                                                                                                                                  |
| F-24 | Nine 220px previews is a lot of scrolling at 375                                                                                      | **Deferred** — collapsing previews on phone changes the module's shape; needs a product call.                                                                                                                                                                                      |
| F-25 | Accordion rows signal state only by chevron direction                                                                                 | **Fixed (a11y)** — `aria-expanded` + `aria-controls` on the shared `StyleSection`.                                                                                                                                                                                                 |
| F-26 | Template labels were 10px under ragged thumbs                                                                                         | **Fixed** — 11px, tighter leading.                                                                                                                                                                                                                                                 |
| F-27 | Public Pages and Marketing both own guest surfaces with no cross-reference                                                            | **Deferred** — navigation change across two modules, out of this pass.                                                                                                                                                                                                             |
| F-28 | `DropdownMenuLabel className="!text-[10px]"`                                                                                          | **Fixed** — plain `text-[10px]`; `twMerge` already wins.                                                                                                                                                                                                                           |
| F-29 | Phone sections toggles sit ~62px apart                                                                                                | **Retired** — measured 44px rows plus deliberate spacing; reads calm, not wasteful.                                                                                                                                                                                                |
| S-1  | Showcase preview iframe put the full admin JWT in the URL                                                                             | **Open** — the outer frame uses `referrerPolicy="no-referrer"`, but the nested map iframe uses `no-referrer-when-downgrade` and can still send the preview URL and its token to the map provider. Replacing the token with a scoped preview ticket is the remaining server change. |
| A11y | Nested `<button>`: a live showcase page rendered inside each template radio                                                           | **Fixed** — the thumb surface is `inert`, so its buttons leave the tab order and React stops warning.                                                                                                                                                                              |

## Tests added or updated

| File                                                                        | Kind       | Covers                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui/e2e/features/dashboard/public-pages/publicPages.spec.ts`                | `@ci`      | 11 tests: three gallery sections and nine cards, copy menu grouping, dates picker (new primary label), SD refund picker, free-plan badge, editor sections panel, **card geometry at 1024 (F-01)** and **editor header at 390 (F-02)**. |
| `ui/e2e/features/dashboard/public-pages/publicPagesUxReview.spec.ts`        | `@demo`    | 17 captures (5 viewports, both pickers, three editors, three guest states) used to build the comparison pairs.                                                                                                                         |
| `ui/e2e/features/dashboard/public-pages/publicPagesTour.slowmo.spec.ts`     | `@demo`    | Six recorded walkthroughs; re-recorded against the fixed UI.                                                                                                                                                                           |
| `ui/src/features/guest/marketing/shared/components/MarketingImage.test.tsx` | unit (dom) | Broken image becomes a labelled placeholder, keeps the description for AT.                                                                                                                                                             |
| `ui/src/features/guest/stay-guide/lib/stayGuidePayload.test.ts`             | unit       | Rejects the partial envelopes that crashed the guest page.                                                                                                                                                                             |

```bash
bun run test:e2e:public-pages          # @ci behaviour
bun run test:e2e:public-pages:tour:video
bun run test                           # unit (node + dom)
```

## Comparisons

Open `comparisons/` under `bun run evidence:path` (mirrors this folder). Each file is one
before/after pair at the same viewport, same fixtures, same scroll position.

| Pair                                                 | What to look at                                                      |
| ---------------------------------------------------- | -------------------------------------------------------------------- |
| `01-gallery-1024`                                    | Cards no longer spill their buttons; descriptions no longer truncate |
| `02-gallery-1440`                                    | Three columns at 1440, named copy, page-shaped previews              |
| `03-gallery-768`, `04-gallery-390`, `05-gallery-375` | Two columns tablet, phone grid                                       |
| `06-copy-sheet-390`                                  | Copy glyph per row                                                   |
| `07-copy-menu-1440`                                  | Group labels at the primitive's scale                                |
| `08-dates-sheet-390`, `09-dates-dialog-1440`         | No next-month days, one live primary                                 |
| `10-booking-picker-1440`                             | Focus in the list, not on X                                          |
| `11-property-390`                                    | Title visible, actions in one menu                                   |
| `12-property-1440`                                   | Contextual page title                                                |
| `13-stay-guide-1440`, `14-showcase-1440`             | Accordion state, inert thumbs, 11px labels                           |
| `16-guest-parkings-390`                              | Broken photo falls back to a neutral card                            |
| `17-guest-review-390`                                | Title, reason and a way back                                         |
| `18-guest-stay-guide-390`                            | Branded card with two actions                                        |

Media in this folder is local evidence (not committed), same convention as the Finance,
Reviews and Settings reviews.

## Still open

| Item                    | Issue                                                   | Why it is not in this pass                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S-1 full fix            | [#633](https://github.com/sprmke/kame-space/issues/633) | Replacing the preview JWT with a scoped, short-lived ticket touches `get-public-showcase` and the editor. the nested map iframe still uses `no-referrer-when-downgrade`, so the leak stays open. |
| F-17 template variety   | [#634](https://github.com/sprmke/kame-space/issues/634) | Six genuinely different layouts is a design project.                                                                                                                                             |
| F-18 reviews card       | [#637](https://github.com/sprmke/kame-space/issues/637) | Needs a content decision (how many reviews, what the empty state says).                                                                                                                          |
| F-24 phone density      | [#635](https://github.com/sprmke/kame-space/issues/635) | Collapsing previews on phone changes what the module is.                                                                                                                                         |
| F-27 module cross-links | [#636](https://github.com/sprmke/kame-space/issues/636) | Navigation change spanning Marketing and Public Pages.                                                                                                                                           |
