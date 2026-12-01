import { Copy, ExternalLink } from 'lucide-react';

import { copyPageEditorPublicLink } from '@/features/dashboard/page-editor/lib/pageEditorPublicLinks';

import { ResponsiveOverflowMenu } from '@/components/mobile/ResponsiveOverflowMenu';
import { Button } from '@/components/ui/button';
import { useIsBelowLg } from '@/hooks/useMediaQuery';

type Props = {
  openHref: string;
  copyHref: string;
  pageLabel: string;
};

/**
 * Guest-page links for the editor header.
 *
 * Phone/tablet: one overflow trigger. Two text buttons plus the page title, the autosave
 * status and the back control cannot fit 390px, and the title used to collapse to zero
 * width (see the Public Pages UX review, F-02).
 * Desktop: the inline pair.
 */
export function PageEditorPreviewActions({ openHref, copyHref, pageLabel }: Props) {
  const isBelowLg = useIsBelowLg();

  if (isBelowLg) {
    return (
      <ResponsiveOverflowMenu
        label="Page links"
        sheetTitle="Page links"
        actionGroups={[
          [
            {
              key: 'copy',
              label: `Copy ${pageLabel} link`,
              icon: <Copy className="size-4" aria-hidden />,
              onSelect: () => void copyPageEditorPublicLink(copyHref, pageLabel),
            },
            {
              key: 'open',
              label: 'Open page',
              icon: <ExternalLink className="size-4" aria-hidden />,
              onSelect: () => window.open(openHref, '_blank', 'noopener,noreferrer'),
            },
          ],
        ]}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Guest page links">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-[44px] gap-1.5 px-3"
        onClick={() => void copyPageEditorPublicLink(copyHref, pageLabel)}
      >
        <Copy className="size-3.5" aria-hidden />
        Copy link
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-[44px] gap-1.5 px-3"
        asChild
      >
        <a href={openHref} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="size-3.5" aria-hidden />
          Open page
        </a>
      </Button>
    </div>
  );
}
