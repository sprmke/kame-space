---
title: 'Guest landing — operator guide'
status: active
tags: [guides, routes]
updated: 2026-11-29
---

# Guest landing — operator guide

Route: `/`

> **Status:** Documented — **Phase 1 (UI only)**. Redesigned guest explore landing; mock data; no public API yet.

## Progress overview

| Section          | E2E save | Validation | Docs       | Notes                                                 |
| ---------------- | -------- | ---------- | ---------- | ----------------------------------------------------- |
| Hero + search    | —        | —          | Documented | Search-first; optional dates                          |
| Interactive hero | —        | —          | Documented | Canvas + stacked stay cards (theme-aware)             |
| Stay categories  | —        | —          | Documented | Quick-filter chips → `/properties`                    |
| Featured stays   | —        | —          | Documented | Horizontal scroll carousel                            |
| Destinations     | —        | —          | Documented | 3 editorial destination tiles                         |
| Social proof     | —        | —          | Documented | Single review + trust stats                           |
| Preview redesign | —        | —          | Documented | `/explore-preview` — cinematic redesign, pending swap |
| Home v2 preview  | —        | —          | Documented | `/home-v2`: same hero, new sections below it          |
| Mobile shell     | —        | —          | Documented | `MarketingLayoutShell` bottom tabs — see below        |

---

## Overview

Public **guest explore home**. Wrapped in **`MarketingLayoutShell`** (nav, footer, theme toggle). Operational booking calendar lives at **`/properties/:propertySlug/calendar`**.

**Browser tab title:** `Kame Space - Home`. The HTML fallback before React hydrates is `Kame Space` (never `Stays`).

**Mobile shell (2026-09-10):** `MarketingLayoutShell` renders a 5-tab `BottomTabBar` (Explore/Properties/Parkings/Account/More, via `MarketingBottomNav.tsx`) on phone/tablet, replacing the old hamburger + full-screen overlay menu. **More** opens `MarketingMoreSheet` (Explore/For hosts/Company/Legal links, contact email and phone, socials, copyright, theme toggle, `ModeSwitcher`, **Dashboard** when signed in, sign out). `MarketingFooter` is desktop-only (`lg+`); phones have no page footer, the More sheet replaces it (both share `marketingSiteLinks.ts`). Top header stays fixed but is logo-only below `lg` — nav links/CTA/account move into the tab bar + sheet. This shell applies uniformly across every route under `MarketingLayoutShell` (this landing page, `/for-hosts*`, `/properties*`, `/parkings*`, `/developments*`, `/services`, `/about`, `/contact`, `/support`, legal pages, `/account/*`) — see [for-hosts.md](./for-hosts.md) and the `mobile-responsive` skill/rule §2b for the full pattern rather than repeating it on every page.

**Legacy compat:** `/?property=<slug>` redirects to **`/properties/<slug>/calendar`**.

### Design intent (vs template clutter)

Inspired by Airbnb/Agoda search-first patterns, but avoids common pain points:

- **Search is primary** — no promo banners blocking the hero
- **Progressive disclosure** — fewer sections; no long how-it-works / testimonial carousel on home
- **Visual hierarchy** — photography-led cards, horizontal scroll for stays (scan-friendly)
- **Optional dates** — guests can search by destination only. Picking a single day counts as a one-night stay, so the calendar never submits a range the edge rejects.
- **Light + dark** — semantic tokens + theme-aware hero canvas
- **Phone search** — below 1024px the hero shows one **Start your search** pill that opens a full-screen search: All / Properties / Developments / Parkings tabs, then Where (recent searches + suggestions), When (vertical month calendar) and Who (steppers), with **Clear all** and **Search** pinned at the bottom. Contract: [`search.md`](./search.md) § Phone and tablet search.

---

## Host-facing knowledge

This is the main guest homepage: search, featured stays, and destination tiles that send people into the property catalog. Hosts rarely land here unless they switch back to "explore" mode.

**Common host questions**

- Q: Why does KameSpace have a new icon?
  A: The four-piece shell is the new KameSpace logo. Your account, bookings and organization branding stay the same. A saved home-screen icon or shared link preview may take longer to refresh than the website.
- Q: How often does the Featured stays row change?
  A: It refreshes every few minutes and always shows active homes with the best ratings first.
- Q: Will my listing appear on the home page automatically?
  A: Not yet. Featured cards still use sample data until the public catalog is connected to live published properties.
- Q: How do guests get from here to my property?
  A: They search or tap a destination, browse the homes catalog, open your listing, then reserve or contact you from there.
- Q: Where does "Become a host?" take someone?
  A: It switches to host mode and the host marketing page, then sign-in. It doesn't go straight into your dashboard.
- Q: How do I get back to the host dashboard from explore?
  A: Open the avatar menu (desktop) or **More** (phone) and tap **Dashboard**.

---

## Sections

| Section        | Component             | Behavior                                                                                                                                                                                                                         |
| -------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero           | `GuestHero`           | Split layout: search + category chips. Chips are a horizontal snap-scroll strip below `sm` (hidden scrollbar, `snap-x`) and wrap to multiple rows from `sm` up                                                                   |
| Hero animation | `HeroCanvas`          | Pointer-reactive canvas + card stack; animation and card rotation pause while the hero is off screen; card photos use `MarketingImage` (srcset sized to the ≤384px card, front card eager + `fetchpriority=high`, the rest lazy) |
| Search bar     | `HeroSearch`          | Where / dates / guests → `/properties`                                                                                                                                                                                           |
| Featured stays | `FeaturedProperties`  | Live catalog in a horizontal snap-scroll; hidden if empty                                                                                                                                                                        |
| Destinations   | `PopularDestinations` | 3 large editorial tiles                                                                                                                                                                                                          |
| Trust + review | `LandingSocialProof`  | Compact stats + one guest quote                                                                                                                                                                                                  |

Removed from home (still in codebase for reuse): `HowItWorks`, `Testimonials`, `TrustIndicators`, `FeaturedDevelopments`.

---

## Preview redesign — `/explore-preview`

A ground-up redesign of the guest explore landing, served at **`/explore-preview`** for manual review before it replaces `/`. Not linked from nav.

Page component `ExplorePreviewPage.tsx`; all sections under `ui/src/features/guest/marketing/explore-preview/`, all copy in `explore-preview/data/explorePreviewContent.ts` (photos, nightly rates, and the guest review are sample content, flagged in a page footnote).

- **Direction:** cinematic arrival + editorial spine. Full-bleed cross-dissolving destination hero with the real `HeroSearch` in a floating console; then an editorial route through stays, a destination mosaic, a 3-step "how a stay comes together" strip, one guest voice, and a brand-gradient closing CTA. No layout family repeats.
- **Constraints honored:** Plus Jakarta Sans only, existing HSL tokens (teal `--primary` the sole accent; gradient only on the closing band), Lucide icons, framer-motion. One authored motion idea (content rises in) plus the hero dissolve and hover zoom; every motion gated on `prefers-reduced-motion`.
- **Reuses:** `HeroSearch` (unchanged), `MarketingLayoutShell` nav + footer.
- **To ship it:** point `/` at `ExplorePreviewPage`, drop the `/explore-preview` route, and update this guide. (Superseded for now by the current `guest-home` landing.)

Sections: `ExploreHero`, `ExploreTrustRibbon`, `ExploreFeaturedStays`, `ExploreDestinationAtlas`, `ExploreStayJourney`, `ExploreGuestVoice`, `ExploreClosingCta`.

---

## Home: `/`

The guest landing at **`/`**. One job: get a visitor into the catalog. Built entirely on `DESIGN.md` tokens (theme-aware light and dark), Plus Jakarta Sans, the `public-*` type and spacing scale, and the shared listing cards.

Page `ui/src/features/guest/marketing/pages/MarketingHomePage.tsx`; sections under `ui/src/features/guest/marketing/guest-home/components/`. Shared search primitives live in `ui/src/features/guest/marketing/shared/components/hero-search/`.

- **`SpotlightHero`:** rounded photo panel with the headline **Book affordable stays with ease**, one lead line (**Homes, condos and parking, booked directly with verified hosts.**, written to cover every listing type, not only condos; copy in `STATIC_PAGE_COPY.home`, also used for SEO), and the shared `ListingHeroSearch` (submits to `/search`). The panel art is theme-aware: a golden-hour resort render in light mode and a matching moonlit render in dark mode, both with the Kame turtle mascot in the bottom-right foreground (`ui/public/marketing/home/` `hero-day.*` / `hero-night.*`, **1672×941** JPEG masters). A `<picture>` offers AVIF then WebP at **640 / 960 / 1280 / 1672** widths (`sizes` matches `.public-shell`), with JPEG as the last fallback. The numbered candidates are the complete responsive asset set; there is no duplicate unnumbered WebP. Phones take the small file; large and retina screens take the full master. Regenerate with `bun scripts/media/generate-hero-variants.mjs` (or `node` once `sharp` resolves). Both layers stay mounted and the night layer dissolves over the day layer on theme change. The night artwork follows the daytime shoreline, pool rim, slides, buildings, palms, mascot and rock, so those landmarks stay fixed through the dissolve. Each tower uses its aligned night façade to keep balcony rails and window frames distinct. `object-position` anchors both layers to the bottom right so the mascot stays in frame on narrow and wide screens. Reduced motion swaps with no animation. The hero has no stay chip; stay and price live in the catalog below.
- **`ExploreCatalog`:** "Find your next stay, residence or parking" (no lead line) and Stays / Residences / Parking tabs (live totals). Up to 8 real cards per tab using `PropertyCard`, `DevelopmentsGrid`, `ParkingsEntriesGrid`. No city chips (removed 2026-11-30; city pages stay reachable from `/properties`). A centered filled pill button with an arrow (`ArrowPillLink`), "See all N ..." or "Browse all ...", sits under the grid only when the tab has listings (full width on phone); it is hidden while loading, on error, and when empty. Loading skeletons and `ListingLoadError` retry per tab.
- **`SpotlightHero` legibility scrim:** the sunrise render carries its own dark left vignette, so the panel uses two soft layers (`.hero-scrim-base` bottom lift, `.hero-scrim-copy` radial corner shade) plus a `.hero-copy` text shadow on the headline and lead. No straight-edged band across the photo, and the photo layer is still clipped on its own so the search dropdown can extend past the panel. The artwork's black point is lifted in the asset to 20% at the left edge (`hero-day.*`), so the corner no longer reads as a black slab against the light page. White copy clears AA at the p90 background pixel: headline 4.19:1 (needs 3:1), lead 4.52:1 (needs 4.5:1).
- **`BookingSteps` band:** the section sits on `--band` (light `220 14% 92%`, dark `0 0% 11%`) instead of the page canvas, so the full-width edge between the catalog and the steps reads as a section boundary in both themes. `bg-muted/40` was too close to `--background` in light to show the edge.
- **`BookingSteps` (scroll story):** title **Booking made simple** (no eyebrow) and on desktop the lead "Five easy steps, from booking to check-out." Pinned for about five screens of scroll; scrolling down or up moves an example trip through five steps in plain words: **Pick your dates**, **Get confirmed**, **Paperwork done for you** (the scene lists Guest pass, Pet approval and Parking pass under "Handled by your host", each stamped Approved in turn), **Arrive and relax** ("Everything you need for your stay is on one trip page."), **Check out with ease** ("Your deposit comes back once all is in order. Some hosts let you win a voucher for next time."; the scene ends with a "You won 10% off" next-stay voucher row under the refund timeline). The copy does not say the refund is automatic: the host still sends it. Copy avoids product terms (no "request", "trip page" or "stay guide") and does not promise automatic approval. Desktop: two equal columns, step rail with a scroll-linked progress line (click a step to scroll to it). Phone: segmented step bar with the current title and body. The right side is a trip-page preview sized to its content: up to 480px wide (520px at `xl`), at most 590px tall (shorter on short screens), photo strip 112px (128px at `xl`), so it fits a 1024x768 window without clipping. Photo is the first live stay or a condo fallback; name and status pill below it (labels match `guestTripStatusLabel`), five-segment progress, then a scene per step from `BookingStepScenes.tsx`. Labeled "Example trip". Reduced motion: scenes render without animation.
- **`BookDirectReasons`:** on the page canvas, right after `BookingSteps`. Title **Why Kame Space** (renamed from "Why book direct" 2026-11-30). Three cards, each led by a coordinated oversized Kame pose that rises into a soft teal panel once in view (no badges, no spotlight circle; reduced motion keeps it still): **Find lower rates** (`book-direct-lower-rates`, entering from the left with a fully rounded head, spacing and visual weight balanced against the right pose, a slight lower-edge overlap, one paw wrapped over the panel edge and the other holding a lower-price coupon; "Hosts don't pay us a cut of each booking, so they can give you a better price."), **Verified hosts and listings** (`book-direct-verified`, slightly larger than the side poses and rising from the bottom center with both paws overlapping the panel's lower edge and a verified-home badge between them; "Every host verifies their ID, and every listing is approved before guests can book it."), **Get answers 24/7** (the existing `v5-ai-receptionist`, entering from the right; "Stays with our AI assistant reply any time, day or night. You can always ask for the host too."). Titles are Mike's (2026-11-30); the bodies keep the claims scoped (hosts _can_ give a better price, 24/7 applies to stays with the AI assistant). Desktop: three cards side by side. Tablet: picture beside the text. Phone: stacked.
- **`WhyBookHere`:** on the `--band` background, after `BookDirectReasons`; title **What you get with Kame Space** (no eyebrow, no lead, no button). A bento of five tiles, each a small decorative piece of the product above a title and one line: **Everything you need, on one page** (wide tile; mini trip card with the first live stay photo and name, progress, Payment / Rules / Check-in facts, Message host and call buttons), **Easy parking** ("Bringing a car? Reserve a parking slot for the nights you stay."; three bays, the car slides into slot 114), **Save places you like** (two saved stays with hearts), **Reviews from real stays** (five stars and a short guest quote; reviews are only left from the trip page after check-out), **A reward for next time** (next-stay voucher; copy says _some hosts_). Building forms and the stay guide are left to `BookingSteps` so the page does not say them twice. Desktop: 3 columns, trip tile spans 2. Tablet: 2 columns, trip tile full width. Phone: one column. Tiles fade up once in view; reduced motion shows them still.
- **`StayBand`** (was `HostBand`, a host sign-up band, until 2026-11-30): the page's closing push for guests to book. Compact solid `primary-strong` band with the `arrival` Kame (waving, pulling a suitcase, feet lightly cropped): title **Your next stay starts here**, one line (**Pick a place and your dates, then book straight with the host.**), facts in one row that wraps on phones (Lower rates / Verified listings / Clear cancellation terms; Mike's picks 2026-11-30, with **Clear cancellation terms** in place of "Flexible cancellations" because each host sets its own policy, from flexible to non-refundable), **Explore stays** → `/properties`, **Find parking** → `/parkings`. Hosts still reach `/for-hosts` from the header and footer. The for-hosts closing band (`V5Closing`) uses the same layout.
- **Listings are live.** Sample content: the labeled example trip in `BookingSteps`, the condo photo fallback, and both hero renders.
- **Shared page shell:** nav, footer and every home section use `.public-shell` (`ui/src/index.css`). One class owns both centering and the gutter: `max-width: 84rem` with `padding-inline` 1rem / 1.5rem / 2rem, so the content box is 80rem (1280px) at every width ≥ 1440px. The logo, hero photo panel, catalog cards, steps column and footer columns therefore share one left and right edge. Do not add `mx-auto max-w-*` or horizontal padding on top of it.
- **Shipped.** `/` renders this page. The earlier `guest-landing/` module, `GuestLandingPage`, and the `/v3` preview route were removed; `/v3` now 404s. `/v2` and `/explore-preview` remain as unlinked previews.
- **Legacy redirect:** `/?property=<slug>` still forwards to that property's calendar, so old shared links keep working.
- **SEO:** the page sets `usePageTitle(publicPageTitle('Home'))` and `usePageMeta({ canonicalPath: '/' })`.

---

## Home v2 preview: `/home-v2`

Review route for the next guest landing. Not linked from nav, `noindex`, disallowed in `robots.txt`, canonical `/`. The hero is the live `SpotlightHero` unchanged; everything under it is new. Same data, upcoming trip card and `/?property=` redirect as `/`.

Page `ui/src/features/guest/marketing/pages/GuestHomeV2Page.tsx`; sections in `ui/src/features/guest/marketing/guest-home-v2/components/`; copy in `guest-home-v2/data/homeV2Content.ts` (claims follow [product positioning](../../product-positioning.md)). Section titles and spacing reuse the for-hosts v5 `V5Heading` and `V5_SECTION_Y`, so both landings share one rhythm.

| Order | Section           | Component       | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----- | ----------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Browse by type    | `HomeV2Browse`  | **Stays, residences and parking.** Three photo panels (toggle buttons with `aria-pressed`; cover from the first live listing, stock fallback) with live counts. Desktop: the picked panel widens like an accordion and shows its one line. Phone: three tiles in a row. The picked type fills a snap rail of compact `variant="carousel"` cards (the location-row cards) that always ends in a **See all** / **Browse all** card (`discover` mascot) to its list page. Stays add city chips.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2     | How booking works | `HomeV2Week`    | **Book on Monday. Just show up on Friday.** One example week, pinned for about five screens of scroll. Each scroll step is one moment (request Mon 9:41 PM, host confirms Tue, building pass Thu, check-in details Fri, check out Sun, deposit back Wed). A ten-day strip shades the nights of the stay and slides a marker to the moment; moment days are buttons that jump there. Centre: a phone lock screen over the first live stay's photo (condo fallback) whose clock rolls to each time while the moment's alert lands on top of the stack (three visible). Left: day and time, title, **You** (what the guest does) and **Handled** (what the booking covers). Right (desktop): messages a guest might still send on a typical booking, crossed out with **Not needed here** as each moment lands; on phone the current one shows under the copy. **Play the week** steps through hands-free (Pause stops). The phone is labelled **Example stay**; screen readers get the moments as a list. Copy in `guest-home-v2/data/homeV2Week.ts`. |
| 3     | Why book direct   | `HomeV2Reasons` | **Why book direct on Kame Space.** Three full-width rows divided by hairlines, no cards: **Book direct. You may find a better rate.** (proof: example booking with **Per-booking cut to Kame Space ₱0**, for stays on current host plans), **Hosts and listings are reviewed.** (Recommended badge stamps onto a listing), **Answers, even late at night.** (2:14 AM chat answered by the AI receptionist, participating stays). Each proof plays once in view. No competitor fee numbers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Reduced motion shows every end state. Route fallback: `HomeV2PageSkeleton` (hero, browse panels, rail). Browse hides a listing type once its feed loads with nothing listed, and shows a count only from 3 listings. The phone **Explore** tab is active on `/home-v2` as on `/`. To ship: point `/` at `GuestHomeV2Page`, restore `usePublicStaticRouteSeo('/')`, drop the route, and update this guide.

## SEO

- Registry entry: `home` in `ui/src/lib/seo/publicRoutes.ts` (indexable, in sitemap).
- Canonical: `https://kamespace.com/` regardless of `www.` or preview host.
- Crawler HTML: semantic snapshot from `content/staticPageCopy.ts#STATIC_PAGE_COPY.home`, plus a
  global nav and footer of real links. Browsers never receive it.
- Home title and description come from the registry; the page only calls `usePageMeta({})`.
- Reference: [`architecture/seo.md`](../../architecture/seo.md).

## Implementation map

| Concern  | Path                                                                           |
| -------- | ------------------------------------------------------------------------------ |
| Page     | `ui/src/features/guest/marketing/pages/MarketingHomePage.tsx`                  |
| Sections | `ui/src/features/guest/marketing/guest-home/components/`                       |
| Hero art | `ui/public/marketing/home/` (`hero-day.*`, `hero-night.*`)                     |
| Search   | `ui/src/features/guest/marketing/shared/components/hero-search/HeroSearch.tsx` |
| Content  | `ui/src/features/guest/marketing/shared/data/landingContent.ts`                |
| Layout   | `ui/src/features/guest/marketing/shared/components/MarketingLayoutShell.tsx`   |
| Routes   | `ui/src/features/guest/marketing/routes/index.tsx`                             |

---

## Pending / follow-ups

- [ ] Wire hero search to real property list filters / API
- [ ] Replace mock featured cards with live published properties
- [ ] Re-introduce developments block when catalog API exists (secondary section)

## Platform branding

Shared platform chrome uses the approved F5 shell mark. Light and dark themes keep the teal icon; wordmark text adapts to the background. The public HTML includes a branded default share image, while listing links retain their property photos. Asset inventory and regeneration: [brand assets](../../architecture/brand-assets.md).
