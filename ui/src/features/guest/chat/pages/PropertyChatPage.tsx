import { useEffect, useMemo, useRef, useState } from 'react';

import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';

import { ChevronLeft } from 'lucide-react';
import { createPortal } from 'react-dom';

import { useGuestAuth } from '@/features/guest/auth/context/GuestAuthContext';
import { GuestChatBookingChip } from '@/features/guest/chat/components/GuestChatBookingChip';
import {
  GuestChatHeaderBar,
  GuestChatSearchPanelRow,
} from '@/features/guest/chat/components/GuestChatHeaderBar';
import { GuestChatThread } from '@/features/guest/chat/components/GuestChatThread';
import { PropertyChatEmbedPreview } from '@/features/guest/chat/components/PropertyChatEmbedPreview';
import { VoiceSessionPanel } from '@/features/guest/chat/components/voice/VoiceSessionPanel';
import { useFocusOnClose } from '@/features/guest/chat/hooks/useFocusOnClose';
import { useGuestChatMessages, useGuestChatStart } from '@/features/guest/chat/hooks/useGuestChat';
import { isGuestEmbedPreview } from '@/features/guest/lib/guestEmbedPreview';
import {
  guestPropertyPath,
  guestPropertyPickDatesPath,
} from '@/features/guest/lib/guestPublicPaths';
import { MarketingImage as Image } from '@/features/guest/marketing/shared/components/MarketingImage';
import { GuestStayContextBar } from '@/features/guest/property/components/GuestStayContextBar';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsBelowLg } from '@/hooks/useMediaQuery';
import { useChatThreadSearch } from '@/lib/chat/useChatThreadSearch';
import { captureError } from '@/lib/sentry/capture';
import { cn } from '@/lib/utils';
import { parseGuestInquiryDateRange } from '@/utils/format/dates';

const BOOKING_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A `?bookingId=` deep link. A malformed value is ignored rather than sent to the server,
 * so a hand-edited URL falls back to the normal inquiry flow instead of an error state.
 */
function parseBookingId(searchParams: URLSearchParams): string {
  const raw = searchParams.get('bookingId')?.trim() ?? '';
  return BOOKING_ID_RE.test(raw) ? raw : '';
}

function parseInquiryDates(searchParams: URLSearchParams): {
  checkInDate: string;
  checkOutDate: string;
} | null {
  const checkInDate = searchParams.get('checkInDate')?.trim() ?? '';
  const checkOutDate = searchParams.get('checkOutDate')?.trim() ?? '';
  const range = parseGuestInquiryDateRange(checkInDate, checkOutDate);
  if (!range) return null;
  return { checkInDate, checkOutDate };
}

export function PropertyChatPage() {
  const { propertySlug = '' } = useParams<{ propertySlug: string }>();
  const [searchParams] = useSearchParams();
  const { status, requireGuestAuth } = useGuestAuth();

  // A booked guest opens chat from their trip with `?bookingId=`. The stay dates come
  // from the booking server-side, so they are never asked to pick dates again
  // (plan E9, finding A1).
  const bookingId = useMemo(() => parseBookingId(searchParams), [searchParams]);
  const dates = useMemo(() => parseInquiryDates(searchParams), [searchParams]);
  const propertyPath = guestPropertyPath(propertySlug);
  const embedPreview = isGuestEmbedPreview(searchParams);
  const hasBooking = Boolean(bookingId);
  const hasTarget = hasBooking || Boolean(dates);

  useEffect(() => {
    if (embedPreview || status !== 'anonymous' || !hasTarget) return;
    requireGuestAuth(() => undefined, {
      resume: {
        type: 'navigate',
        to: `${propertyPath}/messages?${searchParams.toString()}`,
      },
    });
  }, [embedPreview, status, hasTarget, requireGuestAuth, propertyPath, searchParams]);

  // Neither a booking nor dates: this is a first inquiry, so ask for dates.
  if (!hasTarget) {
    return <Navigate to={guestPropertyPickDatesPath(propertySlug, 'contactHost')} replace />;
  }

  if (embedPreview) {
    // The dashboard embed preview is always date-driven; a booking id there means nothing.
    if (!dates) {
      return <Navigate to={guestPropertyPickDatesPath(propertySlug, 'contactHost')} replace />;
    }
    return (
      <PropertyChatEmbedPreview checkInDate={dates.checkInDate} checkOutDate={dates.checkOutDate} />
    );
  }

  if (status === 'loading' || status === 'anonymous') {
    return (
      <div className="mx-auto max-w-2xl p-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="mt-4 h-[60vh] w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <PropertyChatContent
      propertySlug={propertySlug}
      bookingId={hasBooking ? bookingId : null}
      checkInDate={dates?.checkInDate ?? ''}
      checkOutDate={dates?.checkOutDate ?? ''}
      propertyPath={propertyPath}
    />
  );
}

function PropertyChatContent({
  propertySlug,
  bookingId,
  checkInDate,
  checkOutDate,
  propertyPath,
}: {
  propertySlug: string;
  /** Booking the guest is asking about; the dates come from it server-side. */
  bookingId: string | null;
  checkInDate: string;
  checkOutDate: string;
  propertyPath: string;
}) {
  const startQuery = useGuestChatStart({
    propertySlug,
    bookingId: bookingId ?? undefined,
    checkInDate,
    checkOutDate,
    enabled: true,
  });
  const [voiceSessionOpen, setVoiceSessionOpen] = useState(false);
  /** Frozen when the call opens so a breakpoint change never remounts the live session. */
  const [fullscreenCall, setFullscreenCall] = useState(false);
  const voiceButtonRef = useRef<HTMLButtonElement>(null);
  const isBelowLg = useIsBelowLg();

  const openVoice = () => {
    setFullscreenCall(isBelowLg);
    setVoiceSessionOpen(true);
  };
  const closeVoice = () => setVoiceSessionOpen(false);
  useFocusOnClose(voiceSessionOpen, voiceButtonRef);
  const voicePanel = (
    <VoiceSessionPanel
      propertySlug={propertySlug}
      onClose={closeVoice}
      className={fullscreenCall ? 'fixed inset-0 z-[60] h-dvh w-full bg-card' : undefined}
      fullscreen={fullscreenCall}
    />
  );

  const conversationId = startQuery.data?.conversationId ?? null;
  const {
    messages,
    isLoading,
    replyStatus,
    send,
    edit,
    unsend,
    uploadAttachment,
    retryFailedMessage,
    assistantTyping,
    aiFeedback,
    submitAiFeedback,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useGuestChatMessages(conversationId);

  const threadSearch = useChatThreadSearch(messages);

  if (startQuery.isError && !startQuery.data) {
    // Keep the transport detail in logs. A guest gets a sentence they can act on.
    captureError(startQuery.error, {
      level: 'warning',
      tags: { chat: 'start', surface: 'guest_property_chat' },
      fingerprint: ['guest_chat', 'start'],
    });
    return (
      <div className="mx-auto w-full max-w-2xl p-4">
        <div className="bg-card border-border rounded-2xl border p-4 shadow-sm sm:p-6">
          <Link
            to={propertyPath}
            className="text-muted-foreground mb-4 inline-flex min-h-[44px] items-center gap-1 text-sm"
          >
            <ChevronLeft className="size-4" aria-hidden />
            Back
          </Link>
          <h1 className="text-base font-semibold">We couldn&apos;t open this chat</h1>
          <p className="text-muted-foreground mt-1 text-sm">Check your connection and try again.</p>
          <Button
            type="button"
            variant="outline"
            className="mt-4 min-h-[44px]"
            onClick={() => void startQuery.refetch()}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const host = startQuery.data?.host;
  const propertyName = startQuery.data?.property?.name ?? 'Property';
  const hostLabel = host?.organizationName?.trim() || 'Host';
  const hostAvatar = host?.ownerAvatarUrl ?? null;

  const hostAvatarNode = (
    <div className="from-primary to-primary/80 relative size-9 shrink-0 overflow-hidden rounded-full bg-gradient-to-br">
      {hostAvatar ? (
        <Image
          src={hostAvatar}
          alt={hostLabel}
          width={36}
          height={36}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs font-bold text-white">
          {hostLabel.charAt(0)}
        </div>
      )}
    </div>
  );

  return (
    <div
      className={cn(
        'bg-card mx-auto flex w-full max-w-3xl flex-col overflow-hidden',
        /* Match MainLayout surface-card radius when flush (sm+ has no card padding). */
        'sm:rounded-3xl',
        /* Mobile: fill remaining viewport under the operational band + footer. */
        'h-[calc(100dvh-12.5rem)]',
        /* Tablet/desktop: roomy messaging pane — fits under the band without looking tiny. */
        'md:h-[min(44rem,calc(100dvh-16rem))]',
        'lg:h-[min(48rem,calc(100dvh-14rem))]',
        'xl:h-[min(52rem,calc(100dvh-12rem))]'
      )}
    >
      {!voiceSessionOpen ? (
        <div className="border-border shrink-0 border-b">
          <div className="px-3 py-2">
            {startQuery.isLoading ? (
              <div className="flex items-center gap-2.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="min-h-[44px] min-w-[44px] shrink-0"
                  asChild
                >
                  <Link to={propertyPath} aria-label="Back to property">
                    <ChevronLeft className="size-5" />
                  </Link>
                </Button>
                <Skeleton className="size-9 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
            ) : (
              <GuestChatHeaderBar
                leading={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="min-h-[44px] min-w-[44px] shrink-0"
                    asChild
                  >
                    <Link to={propertyPath} aria-label="Back to property">
                      <ChevronLeft className="size-5" />
                    </Link>
                  </Button>
                }
                avatar={hostAvatarNode}
                title={hostLabel}
                subtitle={propertyName}
                bookingChip={
                  startQuery.data?.tripPath ? (
                    <GuestChatBookingChip
                      tripPath={startQuery.data.tripPath}
                      checkInDate={startQuery.data.inquiryCheckIn}
                      checkOutDate={startQuery.data.inquiryCheckOut}
                      status={startQuery.data.bookingStatus ?? null}
                    />
                  ) : null
                }
                replyStatus={replyStatus}
                threadSearch={threadSearch}
                searchEnabled={!!conversationId && !isLoading && messages.length > 0}
                onStartVoiceSession={
                  startQuery.data?.voiceReceptionistEnabled ? openVoice : undefined
                }
                voiceButtonRef={voiceButtonRef}
              />
            )}
          </div>
          {!startQuery.isLoading ? <GuestChatSearchPanelRow threadSearch={threadSearch} /> : null}
          {!startQuery.isLoading ? (
            <div className="border-border border-t px-3 py-2">
              <GuestStayContextBar
                checkInDate={checkInDate}
                checkOutDate={checkOutDate}
                width="full"
                density="compact"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {startQuery.isLoading || !conversationId ? (
        <div className="flex flex-1 items-center justify-center p-4">
          <Skeleton className="h-[50vh] w-full rounded-2xl" />
        </div>
      ) : voiceSessionOpen ? (
        fullscreenCall ? createPortal(voicePanel, document.body) : voicePanel
      ) : (
        <GuestChatThread
          conversationId={conversationId}
          propertySlug={propertySlug}
          propertyName={propertyName}
          messages={messages}
          isLoading={isLoading}
          hasInquiryDates
          inquiryCheckIn={checkInDate}
          inquiryCheckOut={checkOutDate}
          stayGuideUrl={startQuery.data?.stayGuideUrl ?? null}
          tripPath={startQuery.data?.tripPath ?? null}
          onStartVoiceSession={
            startQuery.data?.voiceReceptionistEnabled ? openVoice : undefined
          }
          threadSearch={threadSearch}
          searchInHeader
          sending={send.isPending}
          editing={edit.isPending}
          hasOlderMessages={!!hasNextPage}
          loadingOlder={isFetchingNextPage}
          onLoadOlder={() => void fetchNextPage()}
          onRetryFailed={retryFailedMessage}
          onSend={async (text, opts) => {
            await send.mutateAsync({
              text,
              replyToMessageId: opts?.replyToMessageId,
              attachments: opts?.attachments,
            });
          }}
          onUploadAttachment={(file) => uploadAttachment.mutateAsync(file)}
          uploadingAttachment={uploadAttachment.isPending}
          onEdit={async (messageId, text) => {
            await edit.mutateAsync({ messageId, text });
          }}
          onUnsend={async (messageId) => {
            await unsend.mutateAsync(messageId);
          }}
          unsending={unsend.isPending}
          assistantTyping={assistantTyping}
          aiFeedback={aiFeedback}
          onAiFeedback={(messageId, rating) => void submitAiFeedback(messageId, rating)}
        />
      )}
    </div>
  );
}
