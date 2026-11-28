<p align="center">
  <img src="./docs/screenshots/logo.png" alt="Kame Space logo" width="88" />
</p>

# Kame Space

**A multi-tenant short-term rental platform for guests and hosts: listings, booking workflow, inbox, marketing, pricing, finance, and parking in one workspace.**

Guests search stays and parking slots across the Philippines, book from an availability calendar, and submit documents in a guided form. Hosts run every stay through a status workflow with email, AI checks, calendar sync, guest messages, Marketing Studio, and org-level plans. Built as a **Vite + React** SPA with **Supabase Edge Functions** (Deno), **Postgres**, and a host dashboard that installs as a **PWA**.

Live: **[kamespace.com](https://kamespace.com)**

<p align="center">
  <img src="./docs/screenshots/landing-hero.png" alt="Kame Space guest landing page" width="900" />
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#tech-stack">Tech Stack</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite" alt="Vite" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind-3-38bdf8?style=flat-square&logo=tailwindcss" alt="Tailwind" />
  <img src="https://img.shields.io/badge/Supabase-Edge-3FCF8E?style=flat-square&logo=supabase" alt="Supabase" />
  <img src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Deno-Edge_Functions-000?style=flat-square&logo=deno" alt="Deno" />
  <img src="https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square" alt="PWA" />
  <img src="https://img.shields.io/badge/Vercel-000?style=flat-square&logo=vercel" alt="Vercel" />
  <img src="https://img.shields.io/badge/Google-OAuth-4285F4?style=flat-square&logo=google" alt="Google OAuth" />
</p>

---

## Features

### Guest marketplace

- Search **properties**, **parkings**, and **developments** by destination, dates, guests, and filters
- Public listing pages with gallery, amenities, host profile, house rules, and nightly price
- Availability **calendar** into the guest form: IDs, receipts, pets, and parking when the stay needs them
- Stay guide, showcase pages, security deposit form, guest reviews, and a submission success page
- Authenticated **guest portal** (`/account`): trips, stay chat, vouchers, favorites, tickets, and help

### Booking workflow

- Status machine: `PENDING_REVIEW` → documents → check-in → check-out → SD refund → `COMPLETED`, plus `CANCELLED`
- Guest Advice Form (GAF) and pet PDFs with AI receipt checks and inbound approval email
- Every transition goes through one **workflow orchestrator** that drives email, calendar, sheets, and the activity log
- Per-property email and stay-guide templates, with automated guest sends at each step

### Host workspace

- Property **dashboard**: revenue, bookings, occupancy, nightly rate, calendar, and needs-attention queue
- **Bookings** as table, card, kanban board, or calendar, plus a six-step review workflow on each booking
- **Messages** inbox for in-app chat, Facebook, Instagram, and Messenger, with quick replies and automation
- **Pricing and availability** calendar with smart pricing suggestions and optional autopilot
- **Finance** and **maintenance** modules with recurring items, exports, and Telegram reminders
- Reviews, analytics with AI review drafts, templates, public pages, team, and settings

### Organization and plans

- Org-level overview, bookings, properties, parkings, team, plans, announcements, and verification
- One owner plus invited org and property members, each with scoped permissions
- Plans from Free to Business with feature gates and a public pricing page
- Activity log on every mutating action, plus in-app notifications and Web Push

### Inbox and messaging

- Unified guest threads with channel filters, unread and pending states, and reply windows
- AI-assisted reply suggestions with host control
- Per-property **Telegram** bots for operations, staff, finance, and maintenance

### Marketing Studio

- Theme-first workspace: AI Studio, posts, reels, and a publishing plan
- AI copy and poster generation, video from property media, and Meta publish on supported plans
- Marketing planner that suggests the next post or share job from the property calendar

### Pricing, calendars and analytics

- Nightly rate calendar with weekday and weekend rates, custom dates, fees, and date blocks
- Two-way **iCal** sync for Airbnb, Booking.com, and Vrbo on Pro and above
- Host analytics: occupancy, ADR, revenue per night, guest mix, listing visits, export, and AI review drafts

### Parking

- Guest parking requests broadcast to hosts, then claim, PayMongo checkout, and endorsement
- Parking workspace with its own bookings, pricing, finance, team, messages, and settings

### AI and platform admin

- Dashboard **AI assistant** with tools, a credit wallet, and a full-page AI mode
- **Super admin** console: platform health, hosts, approvals, AI usage and limits, plan catalog, subscriptions, payouts, support, and audit log

### Built for phones

- Installable PWA shell with offline drafts, Web Push, and native-feeling bottom sheets and bars
- Every host screen works at 375px, 768px, and desktop

---

## Screenshots

### Guest experience

|                     Landing                     |                       Listing                       |
| :---------------------------------------------: | :-------------------------------------------------: |
| ![Landing](./docs/screenshots/landing-hero.png) | ![Listing](./docs/screenshots/property-listing.png) |

|                       Calendar                        |                    Guest form                    |
| :---------------------------------------------------: | :----------------------------------------------: |
| ![Calendar](./docs/screenshots/property-calendar.png) | ![Guest form](./docs/screenshots/guest-form.png) |

|                     Guest portal                     |                  Sign in                   |
| :--------------------------------------------------: | :----------------------------------------: |
| ![Guest portal](./docs/screenshots/guest-portal.png) | ![Sign in](./docs/screenshots/sign-in.png) |

|                   For hosts                    |                  Plans                   |
| :--------------------------------------------: | :--------------------------------------: |
| ![For hosts](./docs/screenshots/for-hosts.png) | ![Plans](./docs/screenshots/pricing.png) |

### Host workspace

|                      Dashboard                      |                     Bookings                      |
| :-------------------------------------------------: | :-----------------------------------------------: |
| ![Dashboard](./docs/screenshots/host-dashboard.png) | ![Bookings](./docs/screenshots/host-bookings.png) |

|                    Board                    |                        Booking detail                         |
| :-----------------------------------------: | :-----------------------------------------------------------: |
| ![Board](./docs/screenshots/host-board.png) | ![Booking detail](./docs/screenshots/host-booking-detail.png) |

|                     Pricing                     |                     Finance                     |
| :---------------------------------------------: | :---------------------------------------------: |
| ![Pricing](./docs/screenshots/host-pricing.png) | ![Finance](./docs/screenshots/host-finance.png) |

|                      Analytics                      |                      Marketing                      |
| :-------------------------------------------------: | :-------------------------------------------------: |
| ![Analytics](./docs/screenshots/host-analytics.png) | ![Marketing](./docs/screenshots/host-marketing.png) |

|                        Organization                        |
| :--------------------------------------------------------: |
| ![Organization](./docs/screenshots/host-org-dashboard.png) |

### Platform admin

|                 Super admin console                  |
| :--------------------------------------------------: |
| ![Super admin](./docs/screenshots/admin-console.png) |

Capture notes and file list: [`docs/screenshots/README.md`](./docs/screenshots/README.md).

---

## Tech Stack

| Layer        | Technology                                                                     |
| ------------ | ------------------------------------------------------------------------------ |
| Package mgr  | [Bun](https://bun.sh)                                                          |
| Frontend     | [Vite](https://vitejs.dev/) + [React 19](https://react.dev/) + React Router 7  |
| UI           | Tailwind 3, Radix / shadcn, RHF + Zod, TanStack Query 5, Recharts, Lucide      |
| PWA          | `vite-plugin-pwa`, Web Push, offline drafts / outbox                           |
| **API**      | [Supabase Edge Functions](https://supabase.com/docs/guides/functions) (Deno)   |
| **Database** | Postgres 17 (plain SQL migrations), Storage, Auth, Realtime                    |
| Jobs         | Hosted `pg_cron` + `pg_net` into edge cron handlers                            |
| Email        | [Resend](https://resend.com/) (outbound and inbound approvals)                 |
| Payments     | [PayMongo](https://www.paymongo.com/) (host plans + parking checkout)          |
| AI           | Gemini / Groq / Veo through a shared edge AI gateway                           |
| Messaging    | Meta Graph (Messenger, Instagram), Telegram                                    |
| Auth         | Supabase Auth + Google OAuth for hosts, separate guest identity for `/account` |
| Hosting      | [Vercel](https://vercel.com/) + Supabase                                       |
| Tests        | Vitest, Deno tests, Playwright (`@smoke`, `@ci`, `@critical`)                  |

---

## License

Private repository. All rights reserved.

Architecture, route guides, and workflow docs live in [`docs/`](./docs/README.md).
