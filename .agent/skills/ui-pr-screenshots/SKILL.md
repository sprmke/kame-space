---
name: ui-pr-screenshots
description: >-
  REQUIRED before opening or updating a PR that changes UI/UX. Capture before and
  after screenshots of every changed surface, store them off git, and put the
  pairs in the PR body. Mirrors always-on Cursor rule ui-pr-screenshots.mdc.
---

# UI PR screenshots

Always-on rule: **`.cursor/rules/ui-pr-screenshots.mdc`**.
Storage: **`.cursor/rules/local-evidence.mdc`**.

Invoke this skill before `gh pr create` or `/kh-submit-for-review` whenever the
branch changes a user-visible surface.

## 1. Decide the set

List every changed surface from the diff: route, modal, sheet, menu, empty state,
skeleton. For each, plan Before and After at **375** and **1440**. Add **768** if
tablet layout changed.

## 2. Capture Before

Prefer this order:

1. Shots taken **before** the first UI edit on this branch.
2. The same route on `https://kamespace.com`.
3. A clean `develop` preview of the same route.

Same viewport, same scroll position, same open/closed state as After.

## 3. Capture After

Use this worktree's running UI. Drive the real flow: open the page, open the sheet
or modal, wait for data. A single render still is not enough if the change is an
interaction.

If the UI is blank or the API is down, stop. Do not open the PR.

## 4. Store and publish

```bash
EVIDENCE="$(bun run evidence:path)"
# write files under $EVIDENCE/pr/<branch>/before-…png and after-…png
bun run evidence:migrate
```

Upload the review set to a GitHub evidence release that has room and copy the
asset URLs. GitHub caps a release at 1000 assets; uploading to a full one fails
with HTTP 422 (`file_count limited to 1000 assets per release`).

If the PR exists and this machine has `st-agent`, it picks the release for you
and prints the image block to paste. It uploads what `st-agent evidence capture`
or `verify-kame-space` `--pr` saved for this head; add `--file` for each image
captured anywhere else:

```bash
~/Projects/personal-projects/kame-ops/bin/st-agent evidence upload <pr url> --file <path>
```

Otherwise take the first of `agent-evidence`, `agent-evidence-2`,
`agent-evidence-3`, … whose asset count plus your files is 1000 or less:

```bash
gh release view <tag> --json assets --jq '.assets | length'
gh release upload <tag> <files…>
```

The asset takes the file's name, which must be unique in the release. Before this
manual upload, copy each `before-…` / `after-…` file to a name that carries the PR
or issue number (`pr<n>-before-….png`). Do not use `--clobber`; it replaces the
existing asset.

If every existing one is full, create the next number first:
`gh release create <tag> --prerelease --title "Agent PR evidence" --notes "PR screenshots and videos. Not a release."`
Do not delete old assets to make room; merged PRs still link to them.

Keep local paths in the PR body for a reviewer on this machine.

Never `git add` PNG/WebP/MP4 evidence.

## 5. PR body

```markdown
## Screenshots

### <Surface name> · 375

**Before:** ![](before-url)
**After:** ![](after-url)

### <Surface name> · 1440

**Before:** ![](before-url)
**After:** ![](after-url)

Local: `<evidence-root>/pr/<branch>/`
```

`gh pr create --fill` is not allowed for a UI PR. Use an explicit `--body`.

## Done only when

- Every changed surface has Before and After at the required widths
- Files are in the local evidence root
- PR body embeds the pairs
- Binaries are not in git
