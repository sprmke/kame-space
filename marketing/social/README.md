# Social studio

Marketing creative for Facebook, Instagram, TikTok, ads and email, rendered with Remotion. Not part of the app bundle.

```bash
bun install
bun run studio          # preview every composition in the browser
bun run render:stills   # every PNG
bun run render:videos   # every MP4
bun run render:all
SKIP=1 bun run render:all   # only what is missing
bun run gallery         # out/index.html: every piece with a caption to copy
bun run render:filipino     # Filipino (Taglish) set → out/filipino/
bun run gallery:filipino    # out/filipino/index.html with Taglish captions
```

| Path                 | What                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/theme.ts`       | Palette v3 flat tones, format matrix, 9:16 safe zone                                                                                                            |
| `src/primitives.tsx` | `Frame` (per-format design space), type, wordmark, CTA, `Fit`                                                                                                   |
| `src/path.tsx`       | The Path brand device (booking stages as line + diamonds)                                                                                                       |
| `src/device.tsx`     | CSS phone, status bar, lock-screen push                                                                                                                         |
| `src/screens.tsx`    | Phone screens: lock screen, inbox, finance                                                                                                                      |
| `src/bento.tsx`      | Bento feature grid (wide / square / tall)                                                                                                                       |
| `src/concepts.tsx`   | Campaign concepts, each laid out per orientation                                                                                                                |
| `src/videos.tsx`     | Concept → offer end card video factory                                                                                                                          |
| `src/angles/`        | Campaign 2: group chat, day timeline, versus table, two sides, checklist carousel, manifesto + kinetic reel, question post, journey video                       |
| `src/mascot/`        | Campaign 3: Kame v6 mascot as a posable three.js component (`Kame.tsx`, `poses.ts`, `spec.ts`), meet, carry, night shift, ask Kame, crew lineup, carousel, reel |
| `src/features/`      | Feature kits: 17 modules × (ad, hook post, carousel, reel)                                                                                                      |
| `src/filipino/`      | Filipino set: Taglish copy, Filipino-first concepts (Kame na bahala, Noon vs Ngayon), all 17 kits                                                               |
| `src/copy.tsx`       | Shared UI strings (CTA, carousel chrome, offer card) per language                                                                                               |
| `src/glyphWidths.ts` | Jakarta Bold advance widths used by `fit()` to size display lines                                                                                               |
| `scripts/`           | `render.mjs` (output tree), `gallery.ts` + `captions.ts` + `filipinoCaptions.ts`                                                                                |
| `src/Root.tsx`       | Campaign matrix, feature folders and composition ids                                                                                                            |

Output: `out/campaign/<nn-concept>/` and `out/features/<nn-module>/{ad,hook,carousel,reel}/`. Filipino set: same tree under `out/filipino/`. Open `out/index.html` (or `out/filipino/index.html`) to browse everything and copy captions. One feature's kit: `node scripts/render.mjs all 04-smart`.

## Host and guest campaign

Campaigns 24–30 cover weekend stays, parking, Favorites, Guest Inbox, calendar sync, and guest check-in. The first five have a 4:5 feed and 9:16 Story version. The check-in carousel has four 4:5 slides to post in filename order. The arrival poll is a Story background for an Instagram Poll sticker. Each uses a pose from the existing app mascot library.

```bash
for concept in 24-weekend 25-find 26-save 27-one 28-calendar 29-check 30-arrival; do
  node scripts/render.mjs stills "$concept" || exit 1
done
bun run gallery
```

Open `out/index.html` for the post descriptions, captions, and downloads. Guest captions point to browsing pages. Host captions point to `/for-hosts` and include the plan requirements for the advertised integrations. Use the caption's destination for a Story link sticker or a paid ad button. Editable copy and artwork placement live in `src/host-guest/`.

## Staycation stories

Campaigns 31–36 include rainy-day and pillow-pile travel ads, a Taglish group-chat joke, a screenshot-and-share bingo board, a host thank-you, and a check-in song Story. The first five have 4:5 feed, 9:16 Story, and 16:9 landscape versions. Add Instagram's native Add Yours Music sticker to the check-in song Story.

```bash
for concept in 31-rain 32-pillow 33-group 34-staycation 35-little 36-check; do
  node scripts/render.mjs stills "$concept" || exit 1
done
bun scripts/gallery.ts explore
```

Open `out/explore.html` for captions and downloads. Artwork, copy, and layout live in `src/experiments/`. See the [campaign research and image prompts](../../docs/brand/social-creative-experiments.md).

## Philippine topics

Campaigns 37–41 use Philippine event and social signals checked on November 29, 2026. Each ships in 4:5 feed, 9:16 Story, and 16:9 landscape. Game Night also has a silent vertical MP4. The [research and dates](../../docs/brand/philippines-social-topics-2026-11-29.md) include posting windows for the time-sensitive ads.

```bash
for concept in 37-passion 38-long 39-parol 40-bazaar 41-game; do
  node scripts/render.mjs all "$concept" || exit 1
done
bun scripts/gallery.ts ph-now
```

Open `out/ph-now.html` for captions, downloads, and posting notes. Source files live in `src/ph-now/`.

## Pasko-ready stays

Campaigns 42–47 pair Filipino Christmas moments with Kame Space's stay browsing, Stay Guide, parking search, Guest Inbox, and calendar sync. The five ads have 4:5 feed, 9:16 Story, and 16:9 landscape versions. Post the four checklist slides in order.

```bash
for concept in 42-christmas 43-christmas 44-christmas 45-noche 46-christmas 47-christmas; do
  node scripts/render.mjs stills "$concept" || exit 1
done
bun scripts/gallery.ts pasko
```

Open `out/pasko.html` for captions, downloads, and posting notes. Source files live in `src/pasko/`. See the [posting guide and artwork prompts](../../docs/brand/pasko-ready-stays.md).

Renders use `--gl=angle` (set in `render.mjs`) because Kame is drawn with WebGL. Pose reference: `out/mascot/poses.png`.

Formats: story 1080×1920 · portrait 1080×1350 · square 1080×1080 · landscape 1920×1080 · link ad 1200×628 · email hero 1200×600.

Rules and the review checklist: skill `social-creative` (`.agent/skills/social-creative/SKILL.md`).
`out/` is gitignored; renders are reproducible from source.
