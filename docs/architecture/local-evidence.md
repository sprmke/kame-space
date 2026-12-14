# Local evidence — QA screenshots and videos

Binary UX/QA media (PNG, JPEG, WebP, GIF, MP4, WebM, MOV) under `docs/workflow/**` must not live
in git. History bloat and every clone pay for one-off review shots.

## Durable store (outside worktrees)

| How            | Path                                                                    |
| -------------- | ----------------------------------------------------------------------- |
| Default (Orca) | `…/orca/workspaces/<repo>/.local-evidence/` (sibling of every worktree) |
| Fallback       | `~/.local/share/kame-space/evidence/`                                   |
| Override       | `KAME_LOCAL_EVIDENCE_ROOT`                                              |

Print the path: `bun run evidence:path`.

Repo-relative paths are mirrored under that root, so markdown under `docs/workflow/` can still
point at the same relative name while the binary lives only on disk.

Changing branch, creating or removing a worktree, or checking out another PR does **not** delete
the store.

## Commands

```bash
bun run evidence:path
bun run evidence:migrate        # copy gitignored / leftover workflow media into the store
bun run evidence:rm-tracked     # untrack media already copied (after migrate)
bun run evidence:annotate -- --before <dir> --after <dir> --out <dir>
bun run check:workflow-media    # CI / pre-commit: no tracked workflow media
```

`evidence:annotate` diffs each before/after pair, draws red boxes around the
changed regions on both images, and writes an `index.html` viewer. Every UI PR
uses it, per `.cursor/rules/ui-evidence.mdc`.

## Enforcement

- `.gitignore`: `docs/workflow/**/*.{png,jpg,jpeg,webp,gif,mp4,webm,mov}`
- Pre-commit + `ci-quality` / deploy gates run `check:workflow-media`
- Always-on agent rules: `.cursor/rules/local-evidence.mdc` and
  `.cursor/rules/ui-evidence.mdc`

Keep READMEs and comparison indexes in git; keep the binaries local (or a small set on the
`agent-evidence` GitHub release for remote reviewers).
