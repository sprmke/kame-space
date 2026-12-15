import { lazy, Suspense, useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useAdminLayoutFillMain } from '@/features/dashboard/bookings/lib/adminLayoutFillMain';
import type { DesignExportPayload } from '@/features/dashboard/marketing/components/design-editor/DesignEditor';
import { MarketingLibraryHome } from '@/features/dashboard/marketing/components/library/MarketingLibraryHome';
import {
  PublishDialog,
  type PublishMedia,
} from '@/features/dashboard/marketing/components/publishing/PublishDialog';
import { PlannerFinishingBanner } from '@/features/dashboard/marketing/components/planner/PlannerFinishingBanner';
import { PlannerModal } from '@/features/dashboard/marketing/components/planner/PlannerModal';
import { PlannerOpenButton } from '@/features/dashboard/marketing/components/planner/PlannerOpenButton';
import { MarketingEditorHost } from '@/features/dashboard/marketing/components/shared/MarketingEditorHost';
import {
  MarketingStudioModeTabs,
  SlidingTabs,
} from '@/features/dashboard/marketing/components/shared/MarketingStudioModeTabs';
import { MarketingStudioShell } from '@/features/dashboard/marketing/components/shared/MarketingStudioShell';
import { MarketingThemeEditorProvider } from '@/features/dashboard/marketing/components/themes/MarketingThemeEditor';
import {
  MarketingThemeProvider,
  useMarketingTheme,
} from '@/features/dashboard/marketing/components/themes/MarketingThemeProvider';
import { ThemeContextBar } from '@/features/dashboard/marketing/components/themes/ThemeContextBar';
import { ThemesHome } from '@/features/dashboard/marketing/components/themes/ThemesHome';
import type { MarketingVideoExportPayload } from '@/features/dashboard/marketing/lib/marketingEditorPreload';
import type { InstagramSong } from '@/features/dashboard/marketing/lib/video/v2/videoProjectV2Types';
import {
  loadMarketingEditor,
  loadMarketingVideoEditor,
} from '@/features/dashboard/marketing/lib/marketingEditorPreload';
import {
  isPlannerOpen,
  setPlannerOpen,
} from '@/features/dashboard/marketing/lib/planner/plannerRoute';
import {
  isMarketingEditorTab,
  normalizeMarketingStudioTab,
} from '@/features/dashboard/marketing/lib/theme/marketingStudioNav';

import { FeatureUnavailablePanel } from '@/components/feature-availability/FeatureUnavailablePanel';
import { AdminMobilePage } from '@/components/mobile/MobileBrandHero';
import {
  MarketingAiStudioConversationSkeleton,
  MarketingAiStudioHomeSkeleton,
  MarketingEditorSkeleton,
  MarketingLibraryBodySkeleton,
} from '@/components/skeletons/AdminSkeletons';
import { useFeatureAvailability } from '@/lib/featureAvailability/useFeatureAvailability';
import { useIsBelowLg } from '@/hooks/useMediaQuery';

// Lazy-loaded: Polotno (posts), Remotion (videos) and the calendar builder are heavy and
// only load when a design is opened, never for the Library. Same specifiers as
// `marketingEditorPreload` (hovering a Library card warms the chunk).
const DesignEditor = lazy(() =>
  loadMarketingEditor.design().then((m) => ({ default: m.DesignEditor }))
);
const VideoEditor = lazy(() =>
  loadMarketingVideoEditor().then((m) => ({ default: m.VideoEditor }))
);
const MarketingCalendarSection = lazy(() =>
  loadMarketingEditor.calendar().then((m) => ({ default: m.MarketingCalendarSection }))
);
const AiStudioHome = lazy(() =>
  import('@/features/dashboard/marketing/components/ai-studio/AiStudioHome').then((m) => ({
    default: m.AiStudioHome,
  }))
);
const AiStudioConversation = lazy(() =>
  import('@/features/dashboard/marketing/components/ai-studio/AiStudioConversation').then((m) => ({
    default: m.AiStudioConversation,
  }))
);

export function MarketingStudioPage() {
  // Immersive editor — fill the admin main column on mobile (flex chain, not viewport
  // math) so the studio canvas gets real height instead of ~50% of `100vh`.
  useAdminLayoutFillMain(true);

  return (
    <MarketingThemeProvider>
      <MarketingThemeEditorProvider>
        <MarketingStudioWorkspace />
      </MarketingThemeEditorProvider>
    </MarketingThemeProvider>
  );
}

function MarketingStudioWorkspace() {
  const { view, tab, tabReady, setTab, active, item, openItem } = useMarketingTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const aiStudioAvailability = useFeatureAvailability('marketing.ai_studio');
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishMedia, setPublishMedia] = useState<PublishMedia | null>(null);
  const plannerOpen = isPlannerOpen(searchParams);

  const setPlannerModalOpen = useCallback(
    (open: boolean) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          setPlannerOpen(next, open);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const openPublishWithBlob = useCallback(
    (
      blob: Blob,
      mediaType: 'image' | 'video',
      templateId?: string,
      instagramSong?: InstagramSong
    ) => {
      setPublishMedia({ blob, mediaType, templateId, instagramSong });
      setPublishOpen(true);
    },
    []
  );

  const showThemes = view === 'themes';
  // Focus mode: while a design or an AI creation is open, the tab row gives way to its
  // own top bar.
  const editorOpen = (isMarketingEditorTab(tab) || tab === 'generate') && item.mode !== 'library';
  const isBelowLg = useIsBelowLg();
  // Plan is a page action (covers every studio tab). Theme chip stays on the tab row (always compact).
  const showStudioChrome = !showThemes && !editorOpen;
  const planButton = showStudioChrome ? (
    <PlannerOpenButton
      onClick={() => setPlannerModalOpen(true)}
      variant={isBelowLg ? 'hero' : 'default'}
    />
  ) : null;
  const themeBar = showStudioChrome ? <ThemeContextBar compact /> : null;

  const content = (() => {
    if (showThemes) return <ThemesHome />;
    if (!active || !tabReady) {
      if (tab === 'generate') {
        return item.mode === 'library' ? (
          <MarketingAiStudioHomeSkeleton />
        ) : (
          <MarketingAiStudioConversationSkeleton />
        );
      }
      if (item.mode !== 'library') {
        return (
          <MarketingEditorSkeleton
            variant={tab === 'video' ? 'video' : tab === 'calendar' ? 'calendar' : 'design'}
          />
        );
      }
      return (
        <MarketingLibraryBodySkeleton
          title={
            tab === 'video' ? 'Your videos' : tab === 'calendar' ? 'Your calendars' : 'Your posts'
          }
        />
      );
    }

    if (tab === 'generate') {
      const studioOff = !aiStudioAvailability.available && !aiStudioAvailability.isLoading;
      if (studioOff && item.mode === 'library') {
        return (
          <FeatureUnavailablePanel
            label={aiStudioAvailability.label}
            message={aiStudioAvailability.message}
            expectedBackLabel={aiStudioAvailability.expectedBackLabel}
            reason={aiStudioAvailability.reason}
            tone={aiStudioAvailability.tone}
          />
        );
      }
      return (
        <Suspense
          fallback={
            item.mode === 'library' ? (
              <MarketingAiStudioHomeSkeleton />
            ) : (
              <MarketingAiStudioConversationSkeleton />
            )
          }
        >
          {item.mode === 'library' ? (
            <AiStudioHome key={active.key} />
          ) : (
            <AiStudioConversation
              key={`ai:${active.key}`}
              onPublish={(payload) =>
                openPublishWithBlob(payload.blob, payload.mediaType, 'ai-generated')
              }
              onOpenInDesign={(templateId) => openItem(templateId, { tab: 'design' })}
              onOpenInVideo={(templateId) => openItem(templateId, { tab: 'video' })}
            />
          )}
        </Suspense>
      );
    }

    if (item.mode === 'library') {
      return <MarketingLibraryHome key={`${tab}:${active.key}`} contentType={tab} />;
    }

    return (
      <Suspense fallback={<MarketingEditorSkeleton variant={tab} />}>
        <MarketingEditorHost key={`${tab}:${active.key}`} contentType={tab}>
          {(document, nav) =>
            tab === 'design' ? (
              <DesignEditor
                document={document}
                nav={nav}
                onPublish={(payload: DesignExportPayload) =>
                  openPublishWithBlob(payload.blob, 'image', payload.templateId)
                }
              />
            ) : tab === 'video' ? (
              <VideoEditor
                document={document}
                nav={nav}
                onPublish={(payload: MarketingVideoExportPayload) =>
                  openPublishWithBlob(
                    payload.blob,
                    'video',
                    payload.templateId,
                    payload.instagramSong
                  )
                }
              />
            ) : (
              <MarketingCalendarSection
                document={document}
                nav={nav}
                onPublish={(blob) => openPublishWithBlob(blob, 'image', 'calendar')}
              />
            )
          }
        </MarketingEditorHost>
      </Suspense>
    );
  })();

  return (
    <>
      <SlidingTabs value={tab} onValueChange={(next) => setTab(normalizeMarketingStudioTab(next))}>
        <AdminMobilePage
          title="Marketing"
          subtitle="Plan what to post, then make it here."
          titleId="marketing-heading"
          heroTrailing={planButton}
          desktopActions={planButton}
        >
          {!plannerOpen && !showThemes ? (
            <PlannerFinishingBanner onBackToPlan={() => setPlannerModalOpen(true)} />
          ) : null}
          <MarketingStudioShell
            tabs={showStudioChrome ? <MarketingStudioModeTabs /> : null}
            actions={themeBar}
            hasDock={editorOpen && isMarketingEditorTab(tab)}
            fullscreen={editorOpen && tab === 'video'}
          >
            {content}
          </MarketingStudioShell>
        </AdminMobilePage>
      </SlidingTabs>

      <PlannerModal open={plannerOpen} onOpenChange={setPlannerModalOpen} />
      <PublishDialog open={publishOpen} onOpenChange={setPublishOpen} media={publishMedia} />
    </>
  );
}
