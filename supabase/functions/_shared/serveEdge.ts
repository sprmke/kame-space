import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { type AdminUser, verifyAdminJwt } from './auth.ts';
import { type AuthenticatedUser, verifyAuthenticatedUser } from './orgAuth.ts';
import { verifySuperAdminJwt } from './superAdminAuth.ts';
import {
  handleEdgeError,
  handleOptions,
  jsonError,
  jsonResponse,
  requireHttpMethod,
} from './httpResponse.ts';
import { corsHeaders } from './cors.ts';
import { captureSentryException } from './sentry.ts';
import { sendCronCheckIn, type CronMonitorConfig } from './sentryCron.ts';
import { getPlatformSettingsSnapshot } from './platformSettingsCache.ts';
import {
  checkRateLimit,
  checkRateLimitInMemory,
  identityFromRequest,
  isIdentityBlocked,
} from './rateLimit.ts';
import { recordJobHeartbeat } from './systemHealth/jobHeartbeat.ts';
import { type EdgeTimings, timePhase, withServerTiming } from './serverTiming.ts';

/**
 * Default per-user authenticated-wrapper limit — production-readiness doc 23
 * Phase 23.2/23.4. Applies to every `serveAdmin` / `serveAuthenticated` call by
 * default rather than per handler — the same "secure by default" posture as the
 * public gate. A handler that already calls `rateLimitGate` explicitly for a
 * specific expensive action is unaffected; this is an additional, separate
 * counter under its own `scope` string so the two never collide or double-count.
 *
 * Enforcement is a super-admin-controlled switch
 * (`platform_settings.authenticated_rate_limit_enforce`, `/admin/platform-settings`),
 * default OFF (log-only `console.warn`). No measured hosted-traffic baseline exists
 * for authenticated request rates (doc 00 tracks Lighthouse/edge-latency, not
 * per-user request counts), so the shipped default of 300/60s is a reasoned,
 * explicitly-unmeasured starting point — 2.5x the original log-only default —
 * biased loose so a bulk-editing host or a multi-tab polled dashboard does not
 * trip it. A super admin can raise the limit or flip back to log-only from the
 * platform settings page instantly, without a deploy, if real traffic disagrees.
 */
const DEFAULT_AUTHENTICATED_WRAPPER_WINDOW_SEC = 60;

async function enforceOrLogRateCheck(
  req: Request,
  logPrefix: string,
  userId: string,
  timings?: EdgeTimings
): Promise<Response | null> {
  const identity = identityFromRequest(req, { id: userId });
  // Timing is optional: a caller with no interest in the header still gets the
  // rate-limit decision, and the discarded record costs one empty object.
  const t: EdgeTimings = timings ?? {};

  try {
    const blocked = await timePhase(t, 'blocklist', () => isIdentityBlocked(identity));
    if (blocked) {
      console.warn(`[rateLimit:blocked] ${logPrefix} - identity ${identity} is on the block list`);
      return jsonError(req, 'Access temporarily restricted. Contact support.', 403);
    }

    const settings = await timePhase(t, 'settings', () => getPlatformSettingsSnapshot());

    // Log-only is the shipped default. Paying a database write per request just to emit a
    // log line cost 120 to 280 ms in production (measured 2026-11-09) while the handler
    // itself took under 1 ms, so the log-only path now counts in the isolate. Enforcement
    // still uses the durable counter, because a per-isolate count is not a quota.
    const limitOptions = {
      scope: `wrapper-default:${logPrefix}`,
      identity,
      limit: settings.authenticatedRateLimitPerMin,
      windowSec: DEFAULT_AUTHENTICATED_WRAPPER_WINDOW_SEC,
    };
    const decision = await timePhase(t, 'ratelimit', () =>
      settings.authenticatedRateLimitEnforce
        ? checkRateLimit(limitOptions)
        : Promise.resolve(checkRateLimitInMemory(limitOptions))
    );
    if (decision.allowed) return null;

    if (!settings.authenticatedRateLimitEnforce) {
      console.warn(
        `[rateLimit:log-only] ${logPrefix} would have been limited - user ${userId}, ` +
          `${decision.count}/${decision.limit} in ${DEFAULT_AUTHENTICATED_WRAPPER_WINDOW_SEC}s`
      );
      return null;
    }

    console.warn(
      `[rateLimit:enforced] ${logPrefix} blocked - user ${userId}, ` +
        `${decision.count}/${decision.limit} in ${DEFAULT_AUTHENTICATED_WRAPPER_WINDOW_SEC}s`
    );
    // Built directly (not via `jsonError`) so `rateLimited` / `retryAfterSec` and
    // the `Retry-After` header survive — `handleEdgeError` would drop them, per
    // `rateLimitGate`'s own doc comment in rateLimit.ts.
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Too many requests. Please wait a moment and try again.',
        retryAfterSec: decision.retryAfterSec,
        rateLimited: true,
      }),
      {
        status: 429,
        headers: {
          ...corsHeaders(req),
          'Content-Type': 'application/json',
          'Retry-After': String(decision.retryAfterSec),
        },
      }
    );
  } catch {
    // Must never affect the request on an internal error — already fails open
    // inside `checkRateLimit`/`isIdentityBlocked`, this catch is a final backstop.
    return null;
  }
}

/**
 * Handler registry for tests.
 *
 * `serve()` starts an HTTP server the moment a wrapper is called, which is why an
 * `index.ts` could never be imported by a test: importing it booted a server. With
 * `EDGE_HANDLER_TEST=1` the wrapper mounts the composed handler here instead, so a test
 * can call it directly with a `Request` and assert the real HTTP contract (auth tier,
 * validation, envelope, activity side effects) without a deploy.
 *
 * Production is unchanged: the env var is unset there, so `serve()` still runs.
 */
const EDGE_HANDLER_TEST_ENV = 'EDGE_HANDLER_TEST';
const mountedEdgeHandlers = new Map<string, (req: Request) => Promise<Response>>();

function mountEdgeHandler(logPrefix: string, handler: (req: Request) => Promise<Response>): void {
  mountedEdgeHandlers.set(logPrefix, handler);
  if (Deno.env.get(EDGE_HANDLER_TEST_ENV) === '1') return;
  serve(handler);
}

/** Test-only accessor: the composed handler behind a mounted `serve*` wrapper. */
export function getMountedEdgeHandler(
  logPrefix: string
): ((req: Request) => Promise<Response>) | null {
  return mountedEdgeHandlers.get(logPrefix) ?? null;
}

/**
 * Entrypoint that mounts itself with `serve()` and owns its CORS, auth and rate-limit
 * decisions inline: the crons, the guest submission trio, the upload endpoints and the Meta
 * OAuth callback. Routing those through `servePublic` / `serveAdmin` would change behaviour,
 * so this keeps the production path identical (`serve(handler)`) and only adds the test mount.
 */
export function serveHandler(
  logPrefix: string,
  handler: (req: Request) => Promise<Response>
): void {
  mountEdgeHandler(logPrefix, handler);
}

export function serveAdmin(
  logPrefix: string,
  handler: (req: Request, admin: AdminUser) => Promise<Response>
): void {
  mountEdgeHandler(logPrefix, async (req) => {
    const options = handleOptions(req);
    if (options) return options;
    // Verified outside the try so the catch can name the user. A JWT failure leaves it
    // unknown, which is correct: there is no one to attribute it to.
    let userId: string | undefined;
    const timings: EdgeTimings = {};
    try {
      const admin = await timePhase(timings, 'auth', () => verifyAdminJwt(req));
      userId = admin.id;
      const limited = await enforceOrLogRateCheck(req, logPrefix, admin.id, timings);
      if (limited) return withServerTiming(limited, timings);
      const response = await timePhase(timings, 'handler', () => handler(req, admin));
      return withServerTiming(response, timings);
    } catch (error) {
      return withServerTiming(
        await handleEdgeError(req, error, logPrefix, 'Unauthorized', { userId }),
        timings
      );
    }
  });
}

/** Authenticated user whose email is on SUPER_ADMIN_EMAILS — platform-wide settings only. */
export function serveSuperAdmin(
  logPrefix: string,
  handler: (req: Request, user: AuthenticatedUser) => Promise<Response>
): void {
  mountEdgeHandler(logPrefix, async (req) => {
    const options = handleOptions(req);
    if (options) return options;
    let userId: string | undefined;
    const timings: EdgeTimings = {};
    try {
      const user = await timePhase(timings, 'auth', () => verifySuperAdminJwt(req));
      userId = user.id;
      const response = await timePhase(timings, 'handler', () => handler(req, user));
      return withServerTiming(response, timings);
    } catch (error) {
      return withServerTiming(
        await handleEdgeError(req, error, logPrefix, 'Unauthorized', { userId }),
        timings
      );
    }
  });
}

/** Any signed-in user (Google OAuth) — used for org/property management. */
export function serveAuthenticated(
  logPrefix: string,
  handler: (req: Request, user: AuthenticatedUser) => Promise<Response>
): void {
  mountEdgeHandler(logPrefix, async (req) => {
    const options = handleOptions(req);
    if (options) return options;
    let userId: string | undefined;
    const timings: EdgeTimings = {};
    try {
      const user = await timePhase(timings, 'auth', () => verifyAuthenticatedUser(req));
      userId = user.id;
      const limited = await enforceOrLogRateCheck(req, logPrefix, user.id, timings);
      if (limited) return withServerTiming(limited, timings);
      const response = await timePhase(timings, 'handler', () => handler(req, user));
      return withServerTiming(response, timings);
    } catch (error) {
      return withServerTiming(
        await handleEdgeError(req, error, logPrefix, 'Unauthorized', { userId }),
        timings
      );
    }
  });
}

export function servePublic(logPrefix: string, handler: (req: Request) => Promise<Response>): void {
  mountEdgeHandler(logPrefix, async (req) => {
    const options = handleOptions(req);
    if (options) return options;
    const timings: EdgeTimings = {};
    try {
      const response = await timePhase(timings, 'handler', () => handler(req));
      return withServerTiming(response, timings);
    } catch (error) {
      return withServerTiming(await handleEdgeError(req, error, logPrefix), timings);
    }
  });
}

export function serveCronPost(
  logPrefix: string,
  verifySecret: (req: Request) => boolean,
  run: () => Promise<Record<string, unknown>>,
  /**
   * Optional Sentry monitor. Free tier allows exactly one (plan D13), so this is passed by
   * `sd-refund-cron` only; every other job is covered by the systemHealth jobs registry.
   */
  cron?: CronMonitorConfig
): void {
  mountEdgeHandler(logPrefix, async (req) => {
    const options = handleOptions(req);
    if (options) return options;
    try {
      requireHttpMethod(req, 'POST');
      if (!verifySecret(req)) {
        return jsonError(req, 'Unauthorized', 401);
      }
      if (cron) await sendCronCheckIn(cron, 'in_progress');
      const startedAt = Date.now();
      let result: Record<string, unknown>;
      try {
        const raw = (await run()) as Record<string, unknown> & { __heartbeatError?: unknown };
        const { __heartbeatError, ...publicResult } = raw;
        result = publicResult;
        // A run can report a degraded pass (e.g. a soft-skipped query): the HTTP response
        // stays 200 without a Sentry issue, but the heartbeat still records a failure so
        // repeated degraded runs reach the health threshold.
        if (typeof __heartbeatError === 'string' && __heartbeatError) {
          await recordJobHeartbeat(logPrefix, { ok: false, startedAt, error: __heartbeatError });
        } else {
          await recordJobHeartbeat(logPrefix, { ok: true, startedAt });
        }
      } catch (error) {
        // Record the failed run before the outer handler logs it, so the health page sees
        // consecutive failures instead of a stalled "no runs yet" row.
        await recordJobHeartbeat(logPrefix, { ok: false, startedAt, error });
        throw error;
      }
      if (cron) await sendCronCheckIn(cron, 'ok', { durationMs: Date.now() - startedAt });
      console.log(`[${logPrefix}]`, JSON.stringify(result));
      return jsonResponse(req, { success: true, ...result });
    } catch (error) {
      console.error(`${logPrefix}:`, error);
      // A scheduled job that fails silently is the worst failure mode in the system:
      // nobody is watching the endpoint, so the run just does not happen. The `cron`
      // tag is what lets an alert rule target scheduled work specifically.
      await captureSentryException(error, {
        logPrefix: `cron:${logPrefix}`,
        requestId: req.headers.get('x-request-id') ?? undefined,
        url: req.url,
        method: req.method,
        traceHeader: req.headers.get('sentry-trace'),
        tags: { cron: logPrefix },
        fingerprint: ['cron', logPrefix],
        extra: { result: 'check the cron run log for the last successful pass' },
      });
      if (cron) await sendCronCheckIn(cron, 'error', { durationMs: 0 });
      return jsonError(req, (error as Error).message);
    }
  });
}

/**
 * Wraps a raw `serve()` handler that cannot use a `serve*` wrapper (multipart bodies, a
 * non-JSON response, a provider callback). Same capture as the wrappers, so a raw function
 * is not a hole in the error path.
 */
export function withEdgeErrorCapture(
  logPrefix: string,
  handler: (req: Request) => Promise<Response>
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    try {
      return await handler(req);
    } catch (error) {
      return handleEdgeError(req, error, logPrefix);
    }
  };
}
