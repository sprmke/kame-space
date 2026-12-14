# AI code review (CodeRabbit)

CodeRabbit reviews pull requests on `sprmke/kame-space` on its **free open-source plan**. It costs nothing because the repo is public: there are no per-PR fees and no card on file. If the repo ever goes private, the free plan ends. Remove the app at that point; do not start a paid plan.

Config: [`.coderabbit.yaml`](../../.coderabbit.yaml). Issue: [#707](https://github.com/sprmke/kame-space/issues/707).

## What it does

- Reviews ready (non-draft) PRs into `develop` and `main`. It posts a summary plus line comments.
- Re-reviews each push. It pauses after 5 reviewed pushes; comment `@coderabbitai resume` to turn automatic reviews back on.
- Skips drafts, Dependabot PRs, titles containing `[skip review]`, lockfiles, snapshots and the mirrored agent skill folders (`.agent`, `.agents`, `.claude`, `.cursor`, `.opencode`).
- Leaves linting to CI: its own ESLint step is off because it cannot install our dependencies.
- Is **advisory only.** Auto-approval is off, it never requests changes, and every feature that can push commits (unit tests, fix comments, fix CI, merge conflicts) is off. Its check never fails a PR.

It does not replace the `st-agent review run` draft gate or Mike's merge approval.

## Commands (PR comments)

| Comment                                 | Effect                                                       |
| --------------------------------------- | ------------------------------------------------------------ |
| `@coderabbitai review`                  | Review new commits once (also retries a rate-limited review) |
| `@coderabbitai full review`             | Review the whole PR from scratch                             |
| `@coderabbitai pause` / `resume`        | Stop or restart automatic reviews on this PR                 |
| `@coderabbitai ignore` (in the PR body) | Never review this PR                                         |

## Free-plan limits

- The open-source plan allows 1 to 10 PR reviews per developer per hour, depending on repository stars. All agent PRs come from one account, so expect the low end.
- Under 10 stars, CodeRabbit may wait for a manual `@coderabbitai review` comment before reviewing.
- When a review is rate limited, CodeRabbit skips it and does not bill anything. Try again later with `@coderabbitai review`.
