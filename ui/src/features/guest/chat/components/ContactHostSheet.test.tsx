import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ContactHostSheet } from './ContactHostSheet';

vi.mock('@/features/guest/auth/context/GuestAuthContext', () => ({
  useGuestAuth: () => ({ status: 'authenticated', requireGuestAuth: vi.fn() }),
}));
vi.mock('@/features/guest/auth/lib/guestAuthResume', () => ({
  takeContactHostDraft: () => null,
}));
vi.mock('@/features/guest/chat/hooks/useGuestChat', () => ({
  GUEST_CHAT_MESSAGES_KEY: 'guest-chat-messages',
  GUEST_CHAT_RESUME_KEY: 'guest-chat-resume',
  useGuestChatResume: () => ({
    data: {
      hasMessages: true,
      conversationId: 'conversation-1',
      inquiryCheckIn: '2027-01-10',
      inquiryCheckOut: '2027-01-12',
      voiceReceptionistEnabled: true,
    },
    isLoading: false,
  }),
  useGuestChatStart: () => ({ data: undefined, isLoading: false }),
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
vi.mock(
  '@/features/guest/marketing/properties/components/property-detail/BookingCalendarModal',
  () => ({
    BookingCalendarModal: () => null,
  })
);
vi.mock('@/components/ui/responsive-modal', () => {
  const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveModal: ({ open, children }: { open: boolean; children?: ReactNode }) =>
      open ? <div>{children}</div> : null,
    ResponsiveModalClose: ({ children }: { children?: ReactNode }) => children,
    ResponsiveModalContent: Pass,
    ResponsiveModalHeader: Pass,
    ResponsiveModalTitle: Pass,
  };
});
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

function renderSheet() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ContactHostSheet
        open
        onOpenChange={vi.fn()}
        propertySlug="seed-condo"
        propertyName="Seed Condo"
        checkIn={new Date('2027-01-10T00:00:00')}
        checkOut={new Date('2027-01-12T00:00:00')}
        onDatesChange={vi.fn()}
        host={{
          organizationName: 'Seed Host',
          organizationSlug: 'seed-host',
          ownerName: 'Seed Owner',
          ownerAvatarUrl: null,
          organizationLogoUrl: null,
        }}
      />
    </QueryClientProvider>
  );
}

describe('ContactHostSheet voice receptionist focus', () => {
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
    renderSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Talk to Kame' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    act(() => {
      vi.advanceTimersByTime(180);
    });

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Talk to Kame' }));
  });
});
