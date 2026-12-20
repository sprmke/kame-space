import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PropertyChatPage } from './PropertyChatPage';

vi.mock('@/features/guest/auth/context/GuestAuthContext', () => ({
  useGuestAuth: () => ({ status: 'authenticated', requireGuestAuth: vi.fn() }),
}));
vi.mock('@/features/guest/chat/hooks/useGuestChat', () => ({
  useGuestChatStart: () => ({
    data: {
      conversationId: 'conversation-1',
      host: { organizationName: 'Seed Host', ownerAvatarUrl: null },
      property: { name: 'Seed Condo' },
      voiceReceptionistEnabled: true,
    },
    isLoading: false,
    isError: false,
  }),
  useGuestChatMessages: () => {
    const idle = { isPending: false, mutateAsync: vi.fn() };
    return {
      messages: [],
      isLoading: false,
      replyStatus: undefined,
      send: idle,
      edit: idle,
      unsend: idle,
      uploadAttachment: idle,
      retryFailedMessage: vi.fn(),
      assistantTyping: false,
      aiFeedback: {},
      submitAiFeedback: vi.fn(),
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
    };
  },
}));
vi.mock('@/features/guest/chat/components/GuestChatThread', () => ({
  GuestChatThread: () => <div>thread</div>,
}));
vi.mock('@/features/guest/property/components/GuestStayContextBar', () => ({
  GuestStayContextBar: () => null,
}));
vi.mock('@/features/guest/chat/components/voice/ReceptionistAvatar', () => ({
  ReceptionistAvatar: () => null,
}));
vi.mock('@/features/guest/chat/hooks/useVoiceSession', () => ({
  useVoiceSession: () => ({
    phase: 'idle',
    userSpeaking: false,
    toolPending: false,
    captions: [],
    liveCaption: null,
    remainingSeconds: null,
    errorMessage: null,
    start: vi.fn(),
    end: vi.fn(),
    handoffToHost: vi.fn(),
    deleteTranscript: vi.fn(),
    sendText: vi.fn(),
  }),
}));
vi.mock('@/lib/posthog/capture', () => ({ captureAppEvent: vi.fn() }));

function renderChatPage() {
  return render(
    <MemoryRouter
      initialEntries={[
        '/properties/seed-condo/messages?checkInDate=2027-01-10&checkOutDate=2027-01-12',
      ]}
    >
      <Routes>
        <Route path="/properties/:propertySlug/messages" element={<PropertyChatPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PropertyChatPage voice receptionist focus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns focus to Talk to Kame after Not now closes the panel', () => {
    renderChatPage();

    fireEvent.click(screen.getByRole('button', { name: 'Talk to Kame' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    act(() => {
      vi.advanceTimersByTime(180);
    });

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Talk to Kame' }));
  });
});
