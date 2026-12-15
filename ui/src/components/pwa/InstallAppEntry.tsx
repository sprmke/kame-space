import { useEffect, useState, useSyncExternalStore } from 'react';

import { Download, Smartphone } from 'lucide-react';
import { toast } from 'sonner';

import { InstallGuideSheet } from '@/components/pwa/InstallGuideSheet';
import { usePwaEnvironment } from '@/components/pwa/usePwaEnvironment';
import { Button } from '@/components/ui/button';
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalDescription,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
} from '@/components/ui/responsive-modal';
import { Skeleton } from '@/components/ui/skeleton';
import { PLATFORM_APP_NAME } from '@/lib/platformBranding';
import { INSTALL_PROMPT_WAIT_MS, installEntryOffer } from '@/lib/pwa/installEntryOffer';
import { canPromptInstall, promptInstall, subscribeInstallPrompt } from '@/lib/pwa/installPrompt';
import { installGuideFor } from '@/lib/pwa/platform';
import { pwaTelemetry } from '@/lib/pwa/pwaTelemetry';
import { cn } from '@/lib/utils';

type InstallAppEntryProps = {
  /** `button` default, `menu-item` for sheets, `footer` for marketing brand column. */
  variant?: 'button' | 'menu-item' | 'footer';
  className?: string;
  label?: string;
  /** Signed-in host: keep a passive entry when no guide or prompt exists (webviews). */
  hostFallback?: boolean;
};

function useCanPromptInstall(): boolean {
  return useSyncExternalStore(subscribeInstallPrompt, canPromptInstall, () => false);
}

/**
 * Permanent "Install app" entry point. Shown only when this browser can install
 * the app, either through the native prompt or a platform guide. While a
 * guide-less browser is still waiting for that prompt, a skeleton holds the
 * space. Already-installed and unsupported browsers render nothing.
 */
export function InstallAppEntry({
  variant = 'button',
  className,
  label = 'Install app',
  hostFallback = false,
}: InstallAppEntryProps) {
  const env = usePwaEnvironment();
  const canPrompt = useCanPromptInstall();
  const [promptCheckSettled, setPromptCheckSettled] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [inAppOpen, setInAppOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setPromptCheckSettled(true), INSTALL_PROMPT_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const guide = installGuideFor(env.platform);
  const offer = installEntryOffer({
    standalone: env.standalone,
    hasGuide: guide !== null,
    canPrompt,
    promptCheckSettled,
    hasHostFallback: hostFallback,
    inAppBrowser: env.platform.isInAppBrowser,
  });

  if (offer === 'hidden') return null;

  if (offer === 'checking') {
    return (
      <Skeleton
        className={cn(
          variant === 'footer' && 'h-11 w-full max-w-[15rem] rounded-lg',
          variant === 'menu-item' && 'h-11 w-full rounded-lg',
          variant === 'button' && 'h-10 w-28 rounded-lg',
          className
        )}
      />
    );
  }

  const open = async () => {
    pwaTelemetry('install-prompt-shown', { variant: 'manual' });
    if (canPromptInstall()) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') toast.success('Installed. Open it from your home screen.');
      return;
    }
    if (env.platform.isInAppBrowser) {
      setInAppOpen(true);
      return;
    }
    if (guide) {
      setGuideOpen(true);
      return;
    }
    setInAppOpen(true);
  };

  const sheets = (
    <>
      {guideOpen && guide ? (
        <InstallGuideSheet
          open={guideOpen}
          onOpenChange={setGuideOpen}
          platform={env.platform}
          guide={guide}
        />
      ) : null}

      <ResponsiveModal open={inAppOpen} onOpenChange={setInAppOpen}>
        <ResponsiveModalContent className="pb-[max(env(safe-area-inset-bottom),1rem)]">
          <ResponsiveModalHeader>
            <ResponsiveModalTitle>{`Install ${PLATFORM_APP_NAME}`}</ResponsiveModalTitle>
            <ResponsiveModalDescription>
              Open this page in Safari or Chrome to add it to your home screen.
            </ResponsiveModalDescription>
          </ResponsiveModalHeader>
          <Button className="mt-4 w-full" variant="outline" onClick={() => setInAppOpen(false)}>
            Done
          </Button>
        </ResponsiveModalContent>
      </ResponsiveModal>
    </>
  );

  if (variant === 'footer') {
    const footerLabel = label === 'Install app' ? `Install ${PLATFORM_APP_NAME}` : label;
    return (
      <>
        <button
          type="button"
          className={cn(
            'border-border bg-background text-foreground hover:border-primary/40 hover:bg-background focus-visible:ring-ring inline-flex h-11 w-full max-w-[15rem] items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2',
            className
          )}
          onClick={() => void open()}
        >
          <Smartphone className="text-primary size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 truncate">{footerLabel}</span>
        </button>
        {sheets}
      </>
    );
  }

  const content = (
    <>
      {variant === 'menu-item' ? (
        <Smartphone className="text-primary size-4 shrink-0" aria-hidden />
      ) : (
        <Download className="size-3.5" aria-hidden />
      )}
      <span>
        {label === 'Install app' && variant === 'menu-item'
          ? `Install ${PLATFORM_APP_NAME}`
          : label}
      </span>
    </>
  );

  return (
    <>
      <Button
        type="button"
        variant={variant === 'menu-item' ? 'outline' : 'outline'}
        className={cn(
          variant === 'menu-item' &&
            'border-border bg-background text-foreground h-11 w-full justify-start gap-2.5 rounded-lg px-3 text-sm font-semibold shadow-sm',
          className
        )}
        onClick={() => void open()}
      >
        {content}
      </Button>
      {sheets}
    </>
  );
}
