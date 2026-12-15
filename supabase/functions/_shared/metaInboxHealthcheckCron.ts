/**
 * Periodic verification of Meta page webhook subscriptions.
 */

import {
  auditMetaAppSubscriptions,
  expectedMetaWebhookCallbackUrl,
  fetchMetaAppSubscriptions,
  listConnectedFacebookMetaPagesForHealthcheck,
  reconcileMetaAppSubscriptions,
  reconcileMetaConnectionWebhook,
  requiredMetaAppFields,
  type MetaAppSubscriptionProblem,
} from './metaInboxWebhookHealth.ts';
import { verifyCronSecret } from './cronSecretGate.ts';
import { raiseOpsAlertAfterResponse, resolveOpsAlert } from './ops/opsAlert.ts';

export function verifyMetaInboxWebhookHealthcheckCronSecret(req: Request): boolean {
  return verifyCronSecret(req, {
    envKey: 'META_INBOX_WEBHOOK_HEALTHCHECK_CRON_SECRET',
    headerName: 'x-meta-inbox-webhook-healthcheck-cron-secret',
  });
}

/**
 * App-level subscriptions gate delivery before any Page-level setting matters.
 *
 * A Page can look perfectly subscribed while the app itself points at an ngrok tunnel or is
 * switched off, so this runs first and reports separately. Config drift is an ops alert
 * (deduped), not a Sentry exception every 10 minutes.
 */
async function auditAppSubscription(): Promise<{
  problems: MetaAppSubscriptionProblem[];
  error: string | null;
  repaired: string[];
}> {
  let problems: MetaAppSubscriptionProblem[] = [];
  let repaired: string[] = [];
  try {
    let subscriptions = await fetchMetaAppSubscriptions();
    problems = auditMetaAppSubscriptions(subscriptions, {
      expectedCallbackUrl: expectedMetaWebhookCallbackUrl(),
      requiredFields: {
        page: requiredMetaAppFields('page'),
        instagram: requiredMetaAppFields('instagram'),
      },
    });

    if (problems.length > 0) {
      const result = await reconcileMetaAppSubscriptions(problems);
      repaired = result.repaired;
      if (result.failed.length > 0) {
        console.error('[meta-inbox-webhook-healthcheck] app subscribe failed:', result.failed);
      }
      if (result.repaired.length > 0) {
        try {
          subscriptions = await fetchMetaAppSubscriptions();
          problems = auditMetaAppSubscriptions(subscriptions, {
            expectedCallbackUrl: expectedMetaWebhookCallbackUrl(),
            requiredFields: {
        page: requiredMetaAppFields('page'),
        instagram: requiredMetaAppFields('instagram'),
      },
          });
        } catch (verifyError) {
          // Verification read failed after some repairs: keep what we repaired and the last
          // known problems, mark the verification failed, and do not raise or resolve drift.
          const message =
            verifyError instanceof Error
              ? verifyError.message
              : 'App subscription verification read failed';
          console.warn('[meta-inbox-webhook-healthcheck] app subscription verification:', message);
          return { problems, error: message, repaired };
        }
      }
    }

    if (problems.length > 0) {
      console.error('[meta-inbox-webhook-healthcheck] app subscription:', problems);
      await raiseOpsAlertAfterResponse({
        key: 'meta:app_subscription_drift',
        tier: 'p2',
        source: 'job',
        title: 'Meta app webhook subscription drift',
        summary: problems.map((p) => p.detail).join(' ').slice(0, 280),
        context: {
          problem_count: problems.length,
          reasons: problems.map((p) => p.reason),
          objects: problems.map((p) => p.object),
          repaired,
        },
      });
    } else {
      // A clean audit resolves a previously raised drift alert so a later recurrence is not
      // suppressed by the alert dedupe window.
      await resolveOpsAlert('meta:app_subscription_drift', 'Meta app webhook subscriptions clean');
    }
    return { problems, error: null, repaired };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'App subscription check failed';
    console.warn('[meta-inbox-webhook-healthcheck] app subscription check:', message);
    return { problems, error: message, repaired };
  }
}

export async function runMetaInboxWebhookHealthcheck(): Promise<Record<string, unknown>> {
  const appSubscription = await auditAppSubscription();
  const connections = await listConnectedFacebookMetaPagesForHealthcheck();
  let verified = 0;
  let resubscribed = 0;
  let failed = 0;

  for (const connection of connections) {
    const result = await reconcileMetaConnectionWebhook(connection);
    if (result.verified) {
      verified += 1;
      if (result.resubscribed) {
        resubscribed += 1;
      }
      continue;
    }
    failed += 1;
  }

  return {
    scanned: connections.length,
    verified,
    resubscribed,
    failed,
    appSubscription: {
      problems: appSubscription.problems.length,
      error: appSubscription.error,
      repaired: appSubscription.repaired,
      // Names only: the detail can carry a URL but never a token.
      reasons: appSubscription.problems.map((problem) => problem.reason),
    },
  };
}
