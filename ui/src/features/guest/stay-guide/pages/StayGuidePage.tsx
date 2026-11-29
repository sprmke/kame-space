import { Suspense, useEffect, useMemo, useRef } from 'react';

import { Link, useParams, useSearchParams } from 'react-router-dom';

import { GUEST_ACCOUNT_TRIPS_PATH } from '@/features/guest/account/lib/guestAccountPaths';
import { guestPropertyPath } from '@/features/guest/lib/guestPublicPaths';
import { usePreviewOverride } from '@/features/guest/lib/previewOverrideContext';
import { PublicPagePlanAccessOverlay } from '@/features/guest/lib/PublicPagePlanAccessOverlay';
import { getShowcaseTemplate } from '@/features/guest/marketing/showcase/templates/registry';
import {
  useGuestStayGuide,
  useGuestStayGuidePreview,
} from '@/features/guest/stay-guide/hooks/useGuestStayGuide';
import { mapStayGuideData } from '@/features/guest/stay-guide/lib/mapStayGuideData';
import { GuestTripReturnBar } from '@/features/guest/trip/components/GuestTripReturnBar';

import { KameSpaceBrandIcon } from '@/components/branding/KameSpaceBrandIcon';
import { ShowcaseLegalFooterLink } from '@/components/legal/ShowcaseLegalFooterLink';
import { PublicFullBleedPageSkeleton } from '@/components/skeletons/GuestPageSkeletons';
import { Button } from '@/components/ui/button';
import { propertyPublicPageTitle, usePageTitle } from '@/lib/pageTitle';
import { captureAppEvent } from '@/lib/posthog/capture';

function StayGuideLoading() {
  return <PublicFullBleedPageSkeleton label="Loading stay guide" />;
}

function StayGuideUnavailable({
  message,
  propertySlug,
}: {
  message: string;
  propertySlug: string;
}) {
  const propertyHref = propertySlug ? guestPropertyPath(propertySlug) : '/';

  return (
    <div className="bg-background flex min-h-screen items-center justify-center px-4">
      <div className="border-border bg-muted/40 w-full max-w-md rounded-2xl border p-6 text-center shadow-sm sm:p-8">
        <KameSpaceBrandIcon className="mx-auto h-10 w-10" />
        <h1 className="text-foreground mt-3 text-base font-bold sm:text-lg">
          Stay guide unavailable
        </h1>
        <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{message}</p>
        {/* Two ways forward: back to the listing, or into the guest's own trips. */}
        <div className="mt-5 flex flex-col items-stretch justify-center gap-2 sm:flex-row">
          <Button asChild className="min-h-[44px]">
            <Link to={propertyHref}>Back to property</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-[44px]">
            <Link to={GUEST_ACCOUNT_TRIPS_PATH}>View your trips</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function StayGuidePage() {
  const { propertySlug = '' } = useParams<{ propertySlug: string }>();
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') ?? '').trim();
  const isPreview = searchParams.get('preview') === '1';
  const isEmbed = searchParams.get('embed') === '1';
  const previewPropertyId = (searchParams.get('property_id') ?? '').trim();
  const previewOverride = usePreviewOverride();
  const isEditorPreview = previewOverride?.kind === 'stay-guide';

  const tokenQuery = useGuestStayGuide(propertySlug, token);
  const previewQuery = useGuestStayGuidePreview(propertySlug, previewPropertyId);
  const activeQuery = isEditorPreview
    ? {
        data: previewOverride.data,
        isLoading: false,
        isError: false,
        error: null as Error | null,
        planAccessDenied: false,
      }
    : isPreview
      ? previewQuery
      : { ...tokenQuery, planAccessDenied: false };
  const { data, isLoading, isError, error, planAccessDenied } = activeQuery;

  const showcaseData = useMemo(
    () =>
      data
        ? mapStayGuideData({
            dto: data,
            previewPlaceholders: isEditorPreview || isPreview || isEmbed || undefined,
          })
        : null,
    [data, isEditorPreview, isPreview, isEmbed]
  );
  const stayTitle = data?.property.name.trim();
  usePageTitle(stayTitle ? propertyPublicPageTitle(stayTitle, 'Stay Guide') : undefined);
  const stayGuideOpenedRef = useRef(false);

  useEffect(() => {
    if (!data || isEditorPreview || isPreview || stayGuideOpenedRef.current) return;
    stayGuideOpenedRef.current = true;
    captureAppEvent('guest_stay_guide_opened', {
      slug: data.property.slug,
    });
  }, [data, isEditorPreview, isPreview]);

  if (!isEditorPreview && planAccessDenied) {
    return (
      <div className="bg-background relative min-h-[100dvh]">
        <PublicPagePlanAccessOverlay pageLabel="Stay Guide" />
      </div>
    );
  }

  if (!isEditorPreview && !isPreview && !token) {
    return (
      <StayGuideUnavailable
        message="Missing access link. Open the guide from your check-in email."
        propertySlug={propertySlug}
      />
    );
  }

  if (!isEditorPreview && isPreview && !previewPropertyId) {
    return (
      <StayGuideUnavailable
        message="Open the stay guide preview from Public Pages in the dashboard."
        propertySlug={propertySlug}
      />
    );
  }

  if (isLoading) return <StayGuideLoading />;

  if (isError || !data || !showcaseData) {
    return (
      <StayGuideUnavailable
        message={error instanceof Error ? error.message : 'This stay guide is not available.'}
        propertySlug={propertySlug}
      />
    );
  }

  const entry = getShowcaseTemplate(showcaseData.templateKey);
  const Template = entry.component;
  // A guest who arrived from the check-in email needs a way back to the booking and to
  // their host (plan 4.4, findings A7 and D2). Hidden in preview and embed.
  const tripPath = data.tripPath ?? null;
  const showReturnBar = !isPreview && !isEmbed && Boolean(tripPath);

  return (
    <>
      <Suspense fallback={<StayGuideLoading />}>
        <Template data={showcaseData} />
        {!isEditorPreview ? <ShowcaseLegalFooterLink /> : null}
      </Suspense>
      {showReturnBar ? (
        <GuestTripReturnBar tripPath={tripPath} chatPath={data.chatPath ?? null} />
      ) : null}
    </>
  );
}
