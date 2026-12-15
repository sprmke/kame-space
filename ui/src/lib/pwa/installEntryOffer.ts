/**
 * Whether the permanent Install entry should render.
 *
 * A guide exists on platforms that can add the app without `beforeinstallprompt`
 * (iOS, Android menu, macOS Safari 17+). Chromium desktop has no guide: the
 * control waits until the prompt arrives, then hides if it never does.
 */

export type InstallEntryOffer = 'hidden' | 'checking' | 'ready';

export function installEntryOffer(input: {
  standalone: boolean;
  hasGuide: boolean;
  canPrompt: boolean;
  promptCheckSettled: boolean;
  /** Signed-in host: keep the entry so it can open the "open in browser" instructions. */
  hasHostFallback?: boolean;
  /** The fallback copy only makes sense inside another app's webview. */
  inAppBrowser?: boolean;
}): InstallEntryOffer {
  if (input.standalone) return 'hidden';
  if (input.hasGuide || input.canPrompt || (input.hasHostFallback && input.inAppBrowser)) {
    return 'ready';
  }
  if (!input.promptCheckSettled) return 'checking';
  return 'hidden';
}

/** How long a browser with no install guide waits for `beforeinstallprompt`. */
export const INSTALL_PROMPT_WAIT_MS = 1600;
