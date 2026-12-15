import { describe, expect, it } from 'vitest';

import { installEntryOffer } from '@/lib/pwa/installEntryOffer';

describe('installEntryOffer', () => {
  it('hides the entry once the app is already installed', () => {
    const offer = installEntryOffer({
      standalone: true,
      hasGuide: true,
      canPrompt: true,
      promptCheckSettled: true,
    });
    expect(offer).toBe('hidden');
  });

  it('shows the entry when the platform has an install guide', () => {
    expect(
      installEntryOffer({
        standalone: false,
        hasGuide: true,
        canPrompt: false,
        promptCheckSettled: false,
      })
    ).toBe('ready');
  });

  it('shows the entry when the browser can open the install prompt', () => {
    expect(
      installEntryOffer({
        standalone: false,
        hasGuide: false,
        canPrompt: true,
        promptCheckSettled: false,
      })
    ).toBe('ready');
  });

  it('keeps a host entry inside an in-app browser when there is no guide or prompt', () => {
    expect(
      installEntryOffer({
        standalone: false,
        hasGuide: false,
        canPrompt: false,
        promptCheckSettled: true,
        hasHostFallback: true,
        inAppBrowser: true,
      })
    ).toBe('ready');
  });

  it('ignores the host fallback outside an in-app browser', () => {
    expect(
      installEntryOffer({
        standalone: false,
        hasGuide: false,
        canPrompt: false,
        promptCheckSettled: true,
        hasHostFallback: true,
        inAppBrowser: false,
      })
    ).toBe('hidden');
  });

  it('holds a skeleton until a guide-less browser finishes the prompt check', () => {
    expect(
      installEntryOffer({
        standalone: false,
        hasGuide: false,
        canPrompt: false,
        promptCheckSettled: false,
      })
    ).toBe('checking');
  });

  it('hides the entry when the browser cannot install', () => {
    expect(
      installEntryOffer({
        standalone: false,
        hasGuide: false,
        canPrompt: false,
        promptCheckSettled: true,
      })
    ).toBe('hidden');
  });
});
