---
title: 'Developments (guest marketing) — operator guide'
status: active
tags: [guides, routes, developments]
updated: 2026-11-15
---

# Developments (guest marketing) — operator guide

Routes:

- `/developments` — list (location-grouped carousels)
- `/developments/in/:location` — flat list for one place (city slug, e.g. `tagaytay`, `sta-rosa`)
- `/developments/:slug` — detail (hero, amenities, unit + parking previews)
- `/developments/:slug/properties` — all units in development
- `/developments/:slug/parking` — parking slot list
- `/developments/:slug/parking/category` · `…/parking/list` — legacy redirects → `…/parking`

> **Status:** Documented — list + filters live via `list-public-developments` (URL facets/sort, chips, mobile sheet sort). Location browse uses `locationSlug` on the same APIs.

## Progress overview

| Section            | E2E save | Validation | Docs       | Notes                                                                                          |
| ------------------ | -------- | ---------- | ---------- | ---------------------------------------------------------------------------------------------- |
| Developments list  | —        | —          | Documented | Live `list-public-developments`; URL-driven filters + facets                                   |
| Location browse    | —        | —          | Documented | Properties grouped by development                                                              |
| Development detail | —        | —          | Documented | Hero, amenities, unit + parking previews                                                       |
| Properties in dev  | —        | —          | Documented | Links to `/properties/:slug`                                                                   |
| Parking flow       | —        | —          | Documented | Slot list at `…/parking`; Reserve links to `/parkings/:slug` when `detailSlug` is set          |
| Mobile shell       | —        | —          | Documented | `MarketingLayoutShell` bottom tabs — see [index-landing.md](./index-landing.md) § Mobile shell |
| Phone results      | —        | —          | Documented | One sticky row (count + filter badge); `Map` pill on `/developments` and `…/properties`        |

---

## Overview

Condominium / building marketing pages (PMA `features/marketing/developments/**`). Used for multi-unit developments and shared parking listings.

**Unknown slug:** redirects to **`/developments`**.

---

## Host-facing knowledge

Development pages market a whole building or condominium, so guests can browse units, parking slots, and building amenities before opening an individual home listing.

**Common host questions**

- Q: Why does a development show fewer homes than I expect?
  A: Only active homes whose residence name matches the development are counted and shown. Check the residence name on the home's settings.
- Q: When should I use a development page instead of a single property listing?
  A: Use it when you manage multiple units or shared parking in one building. Guests see the building first, then pick a unit or slot.
- Q: How do guests book parking from a development page?
  A: Parking slot cards link to `/parkings/:slug` when the slot is live. Guests reserve through the operational parking form at `/parkings/:slug/form`.
- Q: What do guests see on a phone when they browse developments?
  A: One row under the search bar with the number of developments and a filter button that also holds the sort order. On the main Developments page and on a building's homes page, a **Map** button opens a full-screen map.
- Q: How do guests get back to the developments list from a building page?
  A: The overview card shows Home / Developments / the building name. Home and Developments are links. The building name is the current page. Developments returns to the list.
- Q: Where does the development type show on a building page?
  A: Beside the building name, as a small label such as Condominium. The same type sits beside the name on home and parking pages.
- Q: If a guest hides the filter panel, does it stay hidden on Properties or Parkings?
  A: Yes. The desktop filter panel keeps the last Show or Hide choice across Developments, Properties, Parkings, and search.

---

## List (`/developments`)

**`DevelopmentsListPage`** — **`list-public-developments`** edge function; URL params drive filters/sort; facets from API (types, cities, price, developers). Empty facet sections in the sidebar show **None**. Filters, sort, facets, and paging run in Postgres (`search_public_*` RPCs over the trigger-maintained `public_listing_search` index), so there is no catalog-size ceiling; cards are built for the current page only. See [`PROJECT.md`](../../PROJECT.md#public-listing-search-index-browse-search-seo). `propertyCount` on cards is loaded for the **current page only** (not used for facets/sort), case-insensitive and paged so large developments are never undercounted.

- **Filters:** desktop sidebar starts closed. **Show Filters** / **Hide Filters** is remembered for the tab (`kame.listingFiltersOpen.v1`) and reused on `/properties`, `/parkings`, `/search`, and the nested listing pages. An already-open sidebar does not replay the width animation on remount. Phone sheets stay closed until the guest opens them.
- **Grid view (default):** Airbnb-style rows grouped by **`city`** (`DevelopmentsByLocation` → `DevelopmentsLocationRow`). Unfiltered browse uses `list-public-place-groups?family=developments`, loading six groups with eight previews each; **Show more places** appends the next group window. Each row keeps its clickable title + chevron (**View all** → `/developments/in/:location`), horizontal compact cards, and desktop carousel chevrons. Filtered/list/map modes stay on `list-public-developments`.
- **List view:** flat **`DevelopmentsGrid`** (list layout).
- **Map view:** Google Map with price pins for geocoded developments; a guest pan/zoom **automatically** updates `swLat`/`swLng`/`neLat`/`neLng` in the URL after the map settles (same bbox contract as `/properties`), while programmatic framing does not — opening map view leaves the URL clean and **Reset area** clears the bounds. Full map contract: [`search.md`](./search.md) § Map view. Pin preview links to **`/developments/:slug`**. Requires `VITE_GOOGLE_MAPS_API_KEY`. View mode persists via `?view=map|list` (grid omits `view`). Facets (types, cities, developers, price) are **disjunctive**: each is counted with every _other_ filter applied (scoped to the visible map pool in map view), so multi-select options never collapse after a selection. Filtered grid/list views show a **Previous / Next** pager (URL `page`, 24 per page).

**Phone and tablet (below `lg`):** `/developments`, `/developments/in/:location`, `/developments/:slug/properties` and `/developments/:slug/parking` share the `/search` results row (`ListingMobileResultsBar`: count + round filter button with an applied-filter badge); the desktop toolbar and applied-filter chips are `lg+` only. Pages with a map view (`/developments`, `…/properties`) show a floating **Map** pill that opens the full-screen phone map; see [`search.md`](./search.md) § Map view. `/developments/:slug/properties` shows a skeleton while homes load and **No homes listed here yet** when the development has none (the development itself no longer counts as a guest filter).

On scroll, **`ListingHeroSearch`** morphs into the fixed header center (same behavior as `/properties`). On phones and tablets (below 1024px) the bar is a single **Start your search** pill that opens the full-screen search (Where / When / Who, category tabs, recent searches). Full contract: [`search.md`](./search.md) § Phone and tablet search. The sheet opens on the **Developments** tab (parking routes: **Parkings**).

**Where field:** empty on `/developments` (category index — do not prefill the nav label); city name on `/developments/in/:location`; development name on `/developments/:slug`, `/developments/:slug/properties`, and `/developments/:slug/parking` (`listingSearchDefaultLocation.ts`). Placeholder: **Search developments** (`listingSearchFields.ts`). Parking routes omit the **Who** segment.

---

## Location browse (`/developments/in/:location`)

**`DevelopmentsLocationPage`** — live developments + properties for that place, **grouped by development** (Airbnb-style rows).

- **`:location`** — slugified city (`tagaytay`, `sta-rosa`, …) via shared **`normalizeCityPlace`** + **`toLocationSlug`** (trailing `City` stripped; matches place-groups).
- Loads **`list-public-developments?locationSlug=…`** — filters, sort and pagination run server-side, **12 developments per page** (Previous / Next, URL `page`). Filters, sort, view and page live in the URL (`useListingUrlQuery`).
- **Grid (default):** **`PropertiesByDevelopment`** — one carousel row per development on the current page; title → **`/developments/:slug`**. Row previews come from one **`list-public-properties?development=<page slugs>`** call (up to 48 homes). Developments with no listed homes are hidden from the grid.
- **List:** the current page of developments as **`DevelopmentsGrid`** list cards.
- Toolbar count is **developments**. Below `sm` the `DevelopmentsToolbar` stacks: count on row one, sort + view-mode right-aligned on row two, so the count is never clipped.
- Mobile `DevelopmentsFilters` sheet: flex column (`z-[100]`/`z-[101]`, above the scroll-morph search bar), pinned header + **Show results** / **Clear all** footer with a safe-area inset, scrolling list between.
- Same scroll search morph as `/developments` (`listingScrollSearchPaths` matches `/developments/in/*`).
- Unknown location (no developments there with no filters applied) → redirect to **`/developments`**. Filters with no matches show **Clear filters** instead. Error: **Try again**.

Route is registered **before** `/developments/:slug` so `in` is not treated as a development slug.

---

## Detail (`/developments/:slug`)

**`DevelopmentDetailPage`** — live `list-public-developments?slug=` (`usePublicDevelopment`; slug is applied on the candidate query, not after a full catalog load). Unknown slug → `/developments`. Search bar above compact hero carousel (**Where** = development name). The overview card shows breadcrumbs, developer name, then the building name with the type badge on the same row. Hero CTAs: **View Homes** → **`/developments/:slug/properties`**, **View Parking** → **`/developments/:slug/parking`** (when slots exist — live count via `useDevelopmentHasParking`, shared with the properties page). CTAs sit beside the identity block from `xl` up; below that they stack under it. Loading uses `DevelopmentDetailPageSkeleton`. **`DevelopmentAmenities`**, then **`DevelopmentAvailableSection`** — live `list-public-properties?development=` and `list-public-parkings?developmentSlug=` (waits for both queries; empty rows hidden; no mock fallback).

---

## Properties in development (`/developments/:slug/properties`)

**`DevelopmentPropertiesPage`** — live development + `list-public-properties?development=`. Same layout as **`/properties/in/:location`**: search bar, filter toolbar, **Homes in {development}** heading with **View Parking** → `…/parking` on the right when `list-public-parkings?developmentSlug=` has rows, then property grid/list/map. Cards link to **`/properties/:propertySlug`**. Filters, sort, view and `page` live in the URL; **Previous / Next** pager (24 per page); filters with no matches show **Clear filters**. Unknown development → `/developments`; a failed load shows **Try again** instead of redirecting.

---

## Parking

| Route                  | Page                         | Behavior                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.../parking`          | `DevelopmentParkingListPage` | Live `list-public-parkings?developmentSlug=`. Same layout as `…/properties`: hero search, collapsible **ParkingFilters** sidebar (location, tower, price), toolbar + sort, **Parking in {development}** + **View Homes**. Filters, sort, dates and `page` are sent to the API (48 per page, Previous / Next) and kept in the URL, so counts and pages reflect the filters and availability |
| `.../parking/category` | redirect                     | → `.../parking` (legacy)                                                                                                                                                                                                                                                                                                                                                                   |
| `.../parking/list`     | redirect                     | → `.../parking` (legacy)                                                                                                                                                                                                                                                                                                                                                                   |

**Search bar** — **`ListingHeroSearch`** / **`HeroSearch`**; **Where** = **`{development} Parking`**; **Who** hidden. Search updates `?location` / `?checkIn` / `?checkOut` (dates reserved for future availability checks). **ParkingFilters:** **Location** (Inside / Outside Tower), **Tower** (when Inside Tower selected), price. List shows **available slots only** (`isAvailable`).

Not connected to operational **`/bookings/:id/parking`** (admin/guest pay parking flow).

---

## Breadcrumbs

Detail pages render `Home / Developments / <name>` inside the overview card, above the
developer name (`ListingBreadcrumbs`). The type badge sits on the same row as the
development name, matching property and parking detail. Home and Developments are
green links with no underline. Hover keeps the green and adds an underline. The current page is muted plain text. The same items feed the page's
`BreadcrumbList` JSON-LD. Wraps on phone; no horizontal scroll. Search stays directly
under the site nav.

## SEO

- Registry entries: `developments` (list), `developments-place`, `development-detail`,
  `development-properties`, `development-parking`. The two sub-pages canonicalize to themselves
  but stay out of the sitemap until they list at least one unit or slot.
- Canonical: self on the apex origin.
- Crawler HTML: development detail gets a snapshot with one `<h1>`, the location, and links to
  its homes and parking sub-pages.
- `/developments/:slug/parking/category` and `/parking/list` are redirect aliases and are
  `noindex`.
- Reference: [`architecture/seo.md`](../../architecture/seo.md).

## Implementation map

| Concern    | Path                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Pages      | `ui/src/features/guest/marketing/pages/DevelopmentsListPage.tsx`                                  |
|            | `DevelopmentsLocationPage.tsx`                                                                    |
|            | `DevelopmentDetailPage.tsx`, `DevelopmentPropertiesPage.tsx`                                      |
|            | `DevelopmentParkingListPage.tsx`                                                                  |
| Components | `ui/src/features/guest/marketing/developments/components/**`                                      |
|            | `DevelopmentsByLocation.tsx`, `DevelopmentsLocationRow.tsx`                                       |
| Grouping   | `developments/lib/groupDevelopmentsByLocation.ts`                                                 |
| Place API  | `shared/hooks/usePublicPlaceGroups.ts`; `list-public-place-groups`                                |
|            | `properties/lib/groupPropertiesByDevelopment.ts`                                                  |
| Live APIs  | `usePublicDevelopment`, `usePublicProperties`, `usePublicParkings`                                |
| Mock data  | `developments/data/mockDevelopments.ts` (explore preview / showcase only; no live route reads it) |
| Routes     | `ui/src/features/guest/marketing/routes/index.tsx`                                                |

---

## Testing

| Layer | Path / spec                                          | Manual |
| ----- | ---------------------------------------------------- | ------ |
| E2E   | `publicPagesSmoke.spec.ts` developments list (`@ci`) | —      |

---

## Related docs

- [Properties](./properties.md)
- [Route index](./README.md)

---

## Pending / follow-ups

- [ ] Public API for developments + parking inventory
- [ ] Link parking list to real slot booking / payment flow
