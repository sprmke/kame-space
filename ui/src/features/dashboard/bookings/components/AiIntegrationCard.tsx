import * as React from 'react';

import { Activity, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import {
  useVerifyAiIntegration,
  type AiIntegrationVerifyDto,
} from '@/features/dashboard/bookings/hooks/useAiIntegration';

import {
  AI_PROVIDER_LABEL,
  resolveAiProviderDisplay,
  type AiKeyStatus,
  type AiProviderDisplay,
  type AiProviderName,
} from '@/features/dashboard/bookings/lib/aiProviderDisplay';

import { ClaudeMark } from '@/components/branding/ClaudeMark';
import { GeminiMark } from '@/components/branding/GeminiMark';
import { GroqMark } from '@/components/branding/GroqMark';
import { OpenAiMark } from '@/components/branding/OpenAiMark';
import { friendlyToastError } from '@/lib/feedback/toastMessages';
import { cn } from '@/lib/utils';

type Props = {
  /** Which AI providers have a key in Edge env (names only). */
  ai: AiKeyStatus;
  variant?: 'default' | 'nested';
};

function formatVerifySummary(v: AiIntegrationVerifyDto): string | undefined {
  if (v.ok) return undefined;
  if (v.error) return friendlyToastError(new Error(v.error), 'Connection failed');
  return 'Connection failed';
}

function formatConnectionDetail(v: AiIntegrationVerifyDto): string {
  const parts = ['Connection OK'];
  if (v.latencyMs != null) parts[0] += ` (${v.latencyMs} ms)`;
  return parts.join(' · ');
}

const PROVIDER_TILE: Record<AiProviderName, { connected: string; ready: string }> = {
  gemini: {
    connected: 'border-blue-500/20 bg-blue-500/10',
    ready: 'border-blue-500/15 bg-blue-500/[0.06]',
  },
  groq: {
    connected: 'border-[#F55036]/25 bg-[#F55036]/10',
    ready: 'border-[#F55036]/20 bg-[#F55036]/[0.06]',
  },
  anthropic: {
    connected: 'border-[#D97757]/25 bg-[#D97757]/10',
    ready: 'border-[#D97757]/20 bg-[#D97757]/[0.06]',
  },
  openai: {
    connected: 'border-[#10A37F]/25 bg-[#10A37F]/10',
    ready: 'border-[#10A37F]/20 bg-[#10A37F]/[0.06]',
  },
  opencode_go: { connected: 'border-border bg-muted/60', ready: 'border-border bg-muted/40' },
};

function AiProviderIcon({ provider }: { provider: AiProviderDisplay }) {
  const className = 'size-5 sm:size-[22px]';
  switch (provider) {
    case 'groq':
      return <GroqMark className={className} />;
    case 'anthropic':
      return <ClaudeMark className={className} />;
    case 'openai':
      return <OpenAiMark className={className} />;
    case 'opencode_go':
      return <Sparkles className={cn(className, 'text-muted-foreground')} aria-hidden />;
    default:
      return <GeminiMark className={className} />;
  }
}

export function AiIntegrationCard({ ai, variant = 'default' }: Props) {
  const verify = useVerifyAiIntegration();
  const [lastResult, setLastResult] = React.useState<AiIntegrationVerifyDto | null>(null);

  const provider = resolveAiProviderDisplay(ai.providers);
  const keysConfigured = provider !== 'none';
  const canTest = ai.verifyReady;
  const connected = lastResult?.ok === true;
  const tested = lastResult != null;
  const busy = verify.isPending;

  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
        variant === 'default' && 'bg-muted/20 rounded-lg px-3 py-3'
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={cn(
            'border-border bg-background flex size-9 shrink-0 items-center justify-center rounded-lg border sm:size-10',
            provider !== 'none' &&
              (connected ? PROVIDER_TILE[provider].connected : PROVIDER_TILE[provider].ready),
            provider === 'none' && 'bg-muted/40'
          )}
        >
          <AiProviderIcon provider={provider} />
          {provider !== 'none' ? (
            <span className="sr-only">{AI_PROVIDER_LABEL[provider]} key configured</span>
          ) : null}
        </div>
        <div className="min-w-0">
          <h3 className="text-card-title">AI services</h3>
          <p className="text-card-description mt-0.5">
            Document checks, validations, and other AI-powered features.
          </p>
          {!keysConfigured ? (
            <p className="mt-1.5 text-xs text-amber-800/90 sm:text-[12px] dark:text-amber-200">
              No API keys configured - AI features are skipped when keys are missing.
            </p>
          ) : null}
          {canTest && !tested ? (
            <p className="text-muted-foreground mt-1.5 text-xs sm:text-[12px]">
              Run a connection test to confirm AI services are working.
            </p>
          ) : null}
          {keysConfigured && !canTest ? (
            <p className="text-muted-foreground mt-1.5 text-xs sm:text-[12px]">
              The connection test does not cover the configured provider.
            </p>
          ) : null}
          {tested && connected ? (
            <p className="mt-1.5 text-xs font-medium text-emerald-800 sm:text-[12px] dark:text-emerald-300">
              {formatConnectionDetail(lastResult)}
            </p>
          ) : null}
          {tested && !connected ? (
            <p className="text-destructive mt-1.5 text-xs sm:text-[12px]">
              {lastResult.error ?? 'Connection test failed'}
            </p>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        disabled={busy || !canTest}
        onClick={() =>
          verify.mutate(undefined, {
            onSuccess: (v) => {
              setLastResult(v);
              if (v.ok) {
                toast.success('AI connection verified');
              } else {
                const description = formatVerifySummary(v);
                toast.error('AI connection failed', description ? { description } : undefined);
              }
            },
            onError: (e) => toast.error(friendlyToastError(e, 'Connection test failed')),
          })
        }
        title={
          canTest
            ? 'Ping configured AI providers'
            : keysConfigured
              ? 'The connection test does not cover the configured provider'
              : 'Set an AI provider API key in Edge secrets first'
        }
        className={cn(
          'settings-action inline-flex items-center justify-center gap-1.5 rounded-lg',
          'border-sidebar-border bg-background border',
          'hover:bg-sidebar-accent/40 transition-colors',
          'w-full disabled:pointer-events-none disabled:opacity-40 sm:w-auto'
        )}
      >
        <Activity className="size-3.5 shrink-0" aria-hidden />
        {busy ? 'Testing…' : 'Test connection'}
      </button>
    </div>
  );
}
