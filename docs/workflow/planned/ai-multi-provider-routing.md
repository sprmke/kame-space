---
stage: planned
title: 'AI multi-provider routing: Claude, OpenAI and OpenCode credits with automatic fallback'
status: planned
tags: [planning, ai, gateway, anthropic, openai, opencode, gemini, cost, fallback]
updated: 2026-12-20
---

# AI multi-provider routing

Issue: [#739](https://github.com/sprmke/kame-space/issues/739). Builds on
[`ai-paid-provider-and-production-quotas.md`](./ai-paid-provider-and-production-quotas.md) (Gemini paid key plus
Groq fallback) and the gateway in [`../../architecture/ai-platform.md`](../../architecture/ai-platform.md).

## TL;DR

1. Mike already pays for plans that include **API credits**: Claude Ultra ($200 a month of Claude API credits) and
   ChatGPT Pro (a monthly OpenAI API credit grant). OpenCode Go gives a capped, OpenAI-compatible API. These are
   real API keys an app may use. Cursor gives **no** model API; its `crsr_` keys only run Cursor agents.
2. The gateway gets two new transports (Anthropic Messages, OpenAI-compatible chat) and each feature gets an
   ordered **provider chain** instead of "Gemini, then maybe Groq". The free Gemini keys stay as the last stop.
3. A dead provider costs at most one fast failed call: an in-memory **circuit breaker** skips a provider whose credits
   ran out (until the next refill) or that is rate limited (60 s). Every chain has a total deadline, so failover
   never stacks long timeouts.
4. Monthly credits expire unused, so the chain spends them first, and a per-provider **monthly budget cap** fails
   over a little before the credits run out, so a card on file is never charged by surprise.
5. Gemini stays the only provider for the voice receptionist (Gemini Live) and video (Veo). Image generation gains
   an OpenAI fallback. Everything else (text, JSON, vision, the assistant tool loop) can run on any provider.

## What each subscription gives (checked Dec 20, 2026)

| Plan               | Usable by the app? | How                                                                                                                                                                                                                                                           | Limits                                                                                                                                                                                                                                                                              |
| ------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Claude Ultra**   | Yes                | Claim the monthly API credits in claude.ai Settings > Billing by linking a Claude Console org, then create Console API keys. Claimed Dec 20, 2026 ($200 shown in the Console).                                                                                | $200 per billing cycle, unused credit expires, API requests stop at $0 unless other credit exists. ([Anthropic](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans))                                                                  |
| **ChatGPT Pro**    | Yes                | Claim the API credits benefit in ChatGPT Settings > Billing, link one OpenAI Platform org, create project keys there. Granted again at each renewal.                                                                                                          | Grant per Pro tier ($100 / $200 / $500), no rollover, does not cover Codex. Mike's tier: $200 per cycle (claimed Dec 20, 2026; $128 pro-rated for the first cycle). ([OpenAI](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)) |
| **OpenCode Go**    | Yes, capped        | The Go key (`oc_sk_...`) on the OpenAI-compatible endpoint (`https://opencode.ai/inference/go/openai/v1/chat/completions`, with an `x-opencode-session` header on every request). Model list at `/inference/go/v1/models`, usage at `/inference/go/v1/usage`. | About $12 per 5 hours, $30 per week, $60 per month. Models (GLM, DeepSeek, Qwen, Grok, GPT variants) change often and have per-model retention terms. The dashboard says the plan ends Thursday. ([OpenCode Go](https://opencode.ai/docs/console/go/))                              |
| **Cursor Pro+**    | No                 | `crsr_` keys drive the Cloud Agents API and SDK, not chat completions. Grok API access is a separate prepaid xAI console account. ([Cursor API](https://cursor.com/docs/api))                                                                                 | n/a                                                                                                                                                                                                                                                                                 |
| **Gemini (today)** | Yes                | `GEMINI_API_KEY(S)` from AI Studio. Free tier: low limits, and Google may use free-tier prompts to improve its products.                                                                                                                                      | Free tier quotas.                                                                                                                                                                                                                                                                   |

**Not allowed:** using the sign-in tokens of Claude Code, Codex or Cursor (subscription OAuth) inside an app.
Those are for the person's own interactive use; only the API-credit keys above are permitted for Kame apps.

## Capability matrix (what can stand in for what)

| Capability                  | Gemini           | Claude (Anthropic API)           | OpenAI                                   | OpenCode Go                | Groq            |
| --------------------------- | ---------------- | -------------------------------- | ---------------------------------------- | -------------------------- | --------------- |
| Text                        | yes              | yes                              | yes                                      | yes                        | yes             |
| Schema JSON                 | `responseSchema` | structured outputs / forced tool | `json_schema` strict                     | JSON mode, varies by model | JSON mode       |
| Image input (receipts, IDs) | yes              | yes                              | yes                                      | some models                | Llama 4 Scout   |
| PDF input                   | yes              | yes (document block)             | yes (file input)                         | no                         | no              |
| Tool calling (assistant)    | yes              | yes                              | yes                                      | most models                | yes             |
| Image generation            | Gemini image     | no                               | yes (GPT image)                          | no                         | no              |
| Video generation            | Veo              | no                               | UNVERIFIED (check the API at build time) | no                         | no              |
| Live voice                  | Gemini Live      | no                               | Realtime API (out of scope)              | no                         | no              |
| Speech to text              | yes              | no                               | yes (transcription)                      | no                         | Whisper (today) |

## Kame Space feature routing

Every chain ends at Gemini free, then Groq where the feature already allows it. "PII" features carry guest personal
data; Mike allowed them on Claude and OpenAI, never OpenCode Go (Decision, Dec 20, 2026; see Needs from Mike). Each
feature config carries `pii: boolean`, and the chain runner skips any step whose provider has `piiAllowed: false` for a
PII feature, so the rule holds even if a chain or an `AI_CHAIN_OVERRIDE_<FEATURE>` lists OpenCode Go.

| Feature(s)                                                                                                                                                | Today                     | New chain (first to last)                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `marketing_caption`, `marketing_trends_classify`, `import_column_map`, `voice_polish`, `marketing_image_prompt_enhance`, `marketing_video_prompt_enhance` | Gemini Flash-Lite, Groq   | Claude Haiku, OpenAI small, Gemini paid, OpenCode Go, Gemini free, Groq                                                                                                                 |
| `inbox_suggest`, `review_draft` (PII: guest messages and reviews)                                                                                         | Gemini Flash-Lite, Groq   | Claude Haiku, OpenAI small, Gemini paid, Gemini free, Groq (as today). Never OpenCode Go.                                                                                               |
| `inbox_auto_reply` (PII, tool loop)                                                                                                                       | Gemini Flash-Lite, Groq   | Today's chain until phase 3 adds the tools adapter, then Claude Haiku, OpenAI small, Gemini paid, Gemini free, Groq (as today). Never OpenCode Go.                                      |
| `marketing_template`, `marketing_plan_brief`                                                                                                              | Gemini Flash, Groq        | Claude Sonnet, OpenAI mid, Gemini paid, OpenCode Go, Gemini free, Groq                                                                                                                  |
| `smart_pricing`, `host_analytics`                                                                                                                         | Gemini Flash              | Claude Sonnet, OpenAI mid, Gemini paid, OpenCode Go, Gemini free (no Groq, as today)                                                                                                    |
| `dashboard_assistant`, `dashboard_assistant_complex` (tool loop)                                                                                          | Gemini Flash              | Claude Sonnet, OpenAI mid, Gemini paid, Gemini free (phase 3; tools adapter)                                                                                                            |
| `receipt_validation`, `booking_ai_summary_*` (PII)                                                                                                        | Gemini Flash vision, Groq | Claude Sonnet vision, OpenAI vision, Gemini paid, Gemini free, Groq (as today). Never OpenCode Go.                                                                                      |
| `identity_extraction` (PII, ID photos)                                                                                                                    | Gemini Flash vision, Groq | Claude Sonnet vision, OpenAI vision, Gemini paid, Gemini free. Never OpenCode Go. Dropping Groq here is a deliberate PII change (ID photos to fewer processors), not parity with today. |
| `marketing_image_generate` (draft / standard / premium)                                                                                                   | Gemini image              | Gemini paid, OpenAI image, Gemini free                                                                                                                                                  |
| `marketing_video_generate`                                                                                                                                | Veo                       | Veo paid, Veo free (OpenAI video only if verified in phase 3)                                                                                                                           |
| `marketing_video_captions`                                                                                                                                | Groq Whisper              | Groq Whisper, OpenAI transcription                                                                                                                                                      |
| `voice_receptionist`                                                                                                                                      | Gemini Live               | Unchanged. If Live is down, the existing text chat takes over.                                                                                                                          |
| `ai_integration_verify` (health probe)                                                                                                                    | Gemini Flash-Lite         | Gemini only: it checks the Gemini keys. A per-provider probe comes with the provider health card (#790).                                                                                |

Model IDs live only in `aiModelRouter.ts`. Claude: `claude-haiku-5-5` for Flash-Lite work, `claude-sonnet-5-5` for
Flash work and vision. OpenAI and OpenCode IDs are picked at build time from each `/v1/models` list and recorded
with their prices; no model string outside the router.

## Design

### 1. Provider registry (`_shared/ai/providers.ts`)

```ts
type ProviderId = 'anthropic' | 'openai' | 'opencode_go' | 'gemini_paid' | 'gemini_free' | 'groq';
type ProviderSpec = {
  id: ProviderId;
  configured: () => boolean; // its env key is set
  capabilities: Set<Capability>; // text | json | vision | pdf | tools | image_gen | video_gen | stt
  piiAllowed: boolean; // anthropic, openai, gemini_paid, gemini_free, groq: true; opencode_go: false
  monthlyBudgetUsd: number | null; // AI_BUDGET_USD_<PROVIDER>, e.g. 190 for anthropic
};
```

`gemini_paid` is `GEMINI_API_KEY` (one billed key); `gemini_free` is `GEMINI_API_KEYS` (rotated free keys). A
missing key simply drops the provider from every chain, so local dev with only free Gemini keys behaves as today.

### 2. Chains in the router

`AiModelConfig.groqFallback` and `fallbackModel` become `chain: ChainStep[]`, where a step is
`{ provider, model, inputUsdPer1M, outputUsdPer1M, timeoutMs }`. A helper builds the standard chains so the
feature table stays short. `AI_CHAIN_OVERRIDE_<FEATURE>=anthropic,gemini_free` reorders a chain per env (local
testing of one provider, or an emergency switch) without a deploy of code.

### 3. Transports (`_shared/ai/llmTransport.ts`)

- `anthropicMessages()` on `https://api.anthropic.com/v1/messages`: text, base64 image and PDF blocks, structured
  output, tools.
- `openAiCompatibleChat(baseUrl, key)` shared by OpenAI, OpenCode Go and Groq: text, `image_url` data URIs,
  `response_format: json_schema`, tools.
- `openAiImage()` for the image fallback; `openAiTranscribe()` for the captions fallback.
- A request-shape adapter turns the gateway's neutral request (system, messages, parts, schema, tools) into each
  wire format. Gemini's `responseSchema` (OpenAPI subset) converts to JSON Schema with one tested function.
- The zod validation and one repair retry in `generateStructured` stay provider neutral.
- `check:ai-gateway` already lists `api.anthropic.com` and `api.openai.com`; phase 1 adds `opencode.ai` to the hosts
  that may only appear in `_shared/ai/`.

### 4. Failover rules (fast and bounded)

| Error                                                                                                                            | Next step?                                                                                               | Breaker                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Credit or quota exhausted (Anthropic `credit balance`, OpenAI `insufficient_quota`, OpenCode usage cap, Gemini free daily quota) | yes, at once                                                                                             | Provider down until the next refill (Anthropic and OpenAI: next cycle date in env; OpenCode: the reset time from `/v1/usage`; Gemini free: next midnight Pacific) |
| 429 rate limit                                                                                                                   | yes, at once (no backoff wait)                                                                           | down 60 s, or `retry-after`                                                                                                                                       |
| 5xx, network error, timeout                                                                                                      | yes                                                                                                      | down 60 s after 3 failures in 2 minutes                                                                                                                           |
| Own budget cap reached (`AI_BUDGET_USD_<PROVIDER>`)                                                                              | yes, before the call                                                                                     | down until the next credit cycle (#754)                                                                                                                           |
| 400 invalid request, safety refusal, empty or invalid output after repair                                                        | no (it fails the same everywhere), except: a refusal on a non-PII feature may try the next provider once | none                                                                                                                                                              |
| Auth error (401/403, revoked key)                                                                                                | yes                                                                                                      | down 1 hour, plus an `ops` log line so Mike sees the dead key                                                                                                     |

**Breaker state** lives in memory in each edge isolate (Decision, Dec 20, 2026: no table, so phase 1 needs no
migration). Each isolate pays one fast failed call per dead provider, then skips it with no network call until the
down time ends.

**Deadline:** each feature has `deadlineMs` (today's `timeoutMs` budget). A step starts only if at least its
minimum time is left, and each step's timeout is capped by the time remaining. Primary steps keep short timeouts
(Flash-Lite class 8 to 12 s), so even a slow first provider leaves time for one or two fallbacks. No hedged
(parallel) requests: they double cost for little gain at our traffic.

**Streaming** (assistant, inbox live text): failover only happens before the first token; once text streams, a
mid-stream failure ends the turn with the existing error path.

### 5. Metering and spend

- The `ai_platform_usage_events.provider` column holds the vendor: `gemini` (both the paid and the free key pool,
  so old rows and the health views read as before), `groq` (as today), `anthropic`, `openai`, `opencode_go`. The
  exact chain step (`gemini_paid` or `gemini_free`) goes on the `ai-gateway` log line. `fallback_used` stays true
  for any step after the first. No migration.
- Cost per call uses the step's own price, so host credits are charged fairly whichever provider answered.
- A per-provider spend sum for the current credit cycle drives the budget cap, reset on each provider's cycle date
  (#754). `ai_platform_usage_daily` has one row per organization and date with no provider, so it cannot supply this:
  #754 adds a provider-scoped daily rollup (provider, date, calls, cost), incremented by the gateway with the
  answering provider for every call, platform-only ones such as `marketing_trends_classify` included. That is a
  migration, so it ships with #754, not phase 1. Super-admin **AI usage** gains a provider breakdown:
  calls, spend this cycle, cap, breaker state.
- Credit pools refill monthly, so the defaults put Claude and OpenAI first to use them before they expire.

### 6. Health and settings

`supabase/functions/_shared/ai/providerHealth.ts` reports every configured provider with its breaker state instead of only Gemini and Groq. The
super-admin health page shows them; hosts still see one "AI is available" status.

### 7. Privacy

- Anthropic and OpenAI API traffic is not used for training by default and sits under their commercial terms.
  Google's free Gemini tier may use prompts to improve products, so moving PII features off free Gemini is a
  privacy gain. They are new processors for guest data; Mike allowed them on Dec 20, 2026.
- OpenCode Go routes to third-party model hosts with per-model retention, so it never sees PII features.
- `docs/PROJECT.md` and the privacy notice list the processors once the PII change ships.

## Environments and secrets

| Env                         | Where keys live                                                                                                                                                                                                                                              | Keys                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Local                       | `supabase/.env.local` (git-ignored; `bun run dev:api` merges it into the `functions serve` env file)                                                                                                                                                         | Local keys of each provider, plus the free `GEMINI_API_KEYS` |
| Hosted (dev and production) | Edge secrets of `fwor…`, the one hosted project that serves production too ([`deployment.md`](../../architecture/deployment.md)). A secret push there is a production write: `bun run env:sync:dev -- --push-hosted` (or `supabase secrets set`), Mike only. | Production keys                                              |

New secret names: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENCODE_GO_API_KEY`, `OPENCODE_GO_BASE_URL`,
`AI_BUDGET_USD_ANTHROPIC`, `AI_BUDGET_USD_OPENAI`, `AI_BUDGET_USD_OPENCODE_GO`, `AI_CREDIT_CYCLE_DAY_ANTHROPIC`,
`AI_CREDIT_CYCLE_DAY_OPENAI`. Existing: `GEMINI_API_KEY`, `GEMINI_API_KEYS`, `GROQ_API_KEY`.

One key per app per environment (hosted apart from local), so a leaked or noisy key can be revoked
alone and usage shows per app. In the Claude Console, a workspace per app with its own spend limit; in the OpenAI
Platform, a project per app with its own budget. Auto-reload stays off on both, so credits never turn into card
charges.

Keys are set by `scripts/dev/set-ai-provider-keys.sh` (phase 0): it asks for each key with hidden input, writes
`supabase/.env.local` for local, and only when Mike chooses hosted, pushes to `fwor…` (a production write). No key is ever echoed, logged, pasted into a
chat or committed.

## Phases

| Phase                      | Scope                                                                                                                                                                                                                                                                                                                                                                               | Ships                  | Risk tier      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | -------------- |
| 0. Keys                    | Mike claims credits and creates keys (10 minutes, list below); the key script                                                                                                                                                                                                                                                                                                       | script only            | high (secrets) |
| 1. Gateway core            | Provider registry, Anthropic and OpenAI-compatible transports, schema converter, chain runner, in-isolate breaker, deadline, metering by the answering provider, `check:ai-gateway` hosts. Router keeps today's order (Gemini first), so behaviour is unchanged until phase 2. Unit tests per transport against recorded fixtures; chain tests for every row of the failover table. | server code            | high           |
| 2. Text and vision routing | Text features switch to the new chains, except `inbox_auto_reply`, which waits for the phase 3 tools adapter. Live evals (`bun run eval:ai`) per provider must meet today's gates before a feature switches; a feature whose eval misses on Claude or OpenAI keeps Gemini first. PII features switch the same way (allowed Dec 20, 2026). Super-admin provider breakdown.           | server, small admin UI | high           |
| 3. Tools and media         | Tool loop adapter for Claude and OpenAI (`llmTools.ts`) for the assistant and `inbox_auto_reply`, image generation fallback, captions fallback, OpenAI video only if verified.                                                                                                                                                                                                      | server                 | high           |
| 4. Other Kame apps         | Same pattern per repo (below), each its own issue and PR.                                                                                                                                                                                                                                                                                                                           | per repo               | per repo       |

Done means, per phase: unit tests and `bun run ci:quality` green, live evals at or above today's gates on every
provider the phase turns on, local run with only free Gemini keys still working (regression), and a local smoke test with real keys that forces each provider in turn with `AI_CHAIN_OVERRIDE_*`. The hosted
project is production, so nothing is tried there before the merge; after the deploy, a super-admin forced health
probe per provider confirms the hosted keys.

### Latency budget (phase 2 gate)

Measured locally against the real providers with a new `eval:ai --latency-budget` flag (added in phase 2): p95 per feature on the new primary must not exceed today's p95
by more than 10%, and a forced failover (primary breaker open) must add under 50 ms (the breaker check). A forced
fresh failure (exhausted key, breaker not yet open) adds one failed round trip, measured and recorded in the PR.

## Other Kame apps

| App                                   | AI today                                                                                      | Plan                                                                                                                                                                                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **kame-lends** (SvelteKit on Vercel)  | `src/lib/server/ai`: Gemini plus Groq; receipt extraction, assistant chat                     | Same chain idea in `config.ts` / `transport.ts`: add Anthropic and OpenAI-compatible transports, chains per feature, breaker in memory (Vercel functions are short-lived; use a small DB row like Kame Space). Keys in Vercel env (production, preview) and `.env.local`. |
| **kame-finance**                      | User-supplied keys, `AiKeyProvider = gemini \| groq`, receipt validation                      | Add `anthropic` and `openai` to the provider union, the settings form and the verifier; platform env keys as the default chain.                                                                                                                                           |
| **kame-apply** (FastAPI, pydantic-ai) | Workspace keys in Settings > AI, already supports Anthropic, OpenAI, OpenRouter, Gemini, Groq | No code for Mike's own use: add the Claude and OpenAI keys in his workspace's Settings > AI. Check whether a workspace can hold an ordered fallback list; if not, add pydantic-ai `FallbackModel` (follow-up issue).                                                      |
| **kame-desk** (FastAPI, pydantic-ai)  | OpenAI only (chat and embeddings)                                                             | Set `OPENAI_API_KEY` from the ChatGPT Pro credit org. Add a `FallbackModel` with Claude for chat; embeddings stay OpenAI (changing the embedding model means re-embedding).                                                                                               |
| **kame-hunt**                         | Codex CLI on Mike's sign-in (personal tool)                                                   | No change; it is a personal coding tool, where subscription sign-in is allowed.                                                                                                                                                                                           |
| kame-crew, kame-pick, kame-ops        | No app AI                                                                                     | None.                                                                                                                                                                                                                                                                     |

## Needs from Mike

Status on Dec 20, 2026 (Mike delegated every item below to the coordinator):

1. **Claude Ultra API credits:** claimed into the Console org "Michael Manlulu", auto-reload off. One key per app
   per environment (`kame-local`, `kame-<app>-hosted`), never expiring, kept in the macOS Keychain only.
2. **ChatGPT Pro API credits:** linked to the OpenAI org "Michael Manlulu", auto-reload off, same key set.
3. **OpenCode Go:** let it end (Decision). The code supports it behind `OPENCODE_GO_API_KEY`.
4. **Keys:** in every local env file; Kame Space hosted secrets set on the Supabase project. Other hosted apps get
   theirs when their code that reads them ships.
5. **PII features:** Decision: receipts, booking summaries, ID checks, guest messages and reviews may use Claude and
   OpenAI, never OpenCode Go.
6. **Cursor:** nothing to use for app AI. Revoking unused legacy keys is optional clean-up.

Still Mike's: the yes on each merge.

## Out of scope

- Using subscription sign-in tokens (Claude Code, Codex, Cursor) in any app.
- Replacing Gemini Live for the voice receptionist, or Veo for video.
- Hedged parallel calls, a hosted third-party gateway (OpenRouter, Vercel AI Gateway), or a shared cross-repo
  package (the apps use Deno, SvelteKit and Python; each keeps its own small gateway with the same rules).
