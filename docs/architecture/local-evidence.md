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
bun run check:workflow-media    # CI / pre-commit: no tracked workflow media
```

## Enforcement

- `.gitignore`: `docs/workflow/**/*.{png,jpg,jpeg,webp,gif,mp4,webm,mov}`
- Pre-commit + `ci-quality` / deploy gates run `check:workflow-media`
- Always-on agent rule: `.cursor/rules/local-evidence.mdc`

Keep READMEs and comparison indexes in git; keep the binaries local (or a small set on a GitHub
evidence release for remote reviewers).

GitHub caps a release at 1000 assets and rejects the next upload with HTTP 422, so evidence is
spread over `agent-evidence`, `agent-evidence-2`, and so on. `st-agent evidence upload` picks the
first one with room; the manual steps are in the `ui-pr-screenshots` skill.

## UI/UX pull requests

Any PR that changes a user-visible surface must include before and after screenshots of
every changed page, modal, sheet, or state. Capture 375 and 1440, plus 768 when tablet
layout changed. Put the pairs in the PR body. `gh pr create` is blocked for UI branches
whose body has no before/after screenshot evidence.

Rule: `.cursor/rules/ui-pr-screenshots.mdc`. Skill: `ui-pr-screenshots`.
Shell hooks deny `gh pr create` on a UI branch without that evidence. CI job
`ui-pr-screenshots` fails the same PR if the body is opened or edited without it. The check judges only the files the PR itself
changes (merge-base of the current base branch and the head commit, not the event's `base.sha`) and reads the live
PR body when the job passes `GH_TOKEN`, otherwise the event body. Until the workflows pass `GH_TOKEN`, a rerun after
adding Before/After images still needs a new push.
If the diff touches `ui/**` but changes no rendered surface, put
`ui-evidence: N/A — <why>` in the PR body.
