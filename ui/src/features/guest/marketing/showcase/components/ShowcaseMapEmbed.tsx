import { MapPin } from 'lucide-react';

import { resolvePropertyMapEmbedSrc } from '@/features/guest/marketing/properties/lib/propertyMapEmbed';
import { useShowcaseTheme } from '@/features/guest/marketing/showcase/components/ShowcaseThemeProvider';

import { cn } from '@/lib/utils';

type Props = {
  latitude?: number | null;
  longitude?: number | null;
  address?: string;
  placeId?: string | null;
  mapsUrl?: string | null;
  className?: string;
};

export function ShowcaseMapEmbed({
  latitude,
  longitude,
  address,
  placeId,
  mapsUrl,
  className,
}: Props) {
  const { mode } = useShowcaseTheme();
  const embedSrc = resolvePropertyMapEmbedSrc({
    latitude,
    longitude,
    address,
    placeId,
    mapsUrl,
  });

  if (!embedSrc) {
    // Never leave an empty grey block: name the address so the section still answers
    // "where is this?" (Public Pages UX review, F-19).
    return (
      <div
        className={cn(
          'from-muted/60 to-muted/30 relative flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl bg-gradient-to-br px-6 text-center',
          className
        )}
      >
        <span className="bg-primary/10 text-primary flex size-11 items-center justify-center rounded-full">
          <MapPin className="size-5" aria-hidden />
        </span>
        {address ? (
          <p className="text-foreground max-w-xs text-sm font-medium leading-relaxed">{address}</p>
        ) : null}
        {mapsUrl ? (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary inline-flex min-h-[44px] items-center text-sm font-semibold underline underline-offset-4"
          >
            Open in Maps
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <iframe
      title="Property location map"
      src={embedSrc}
      className={cn(
        'size-full min-h-[240px] border-0',
        mode === 'dark' && 'property-map-embed-dark',
        className
      )}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
    />
  );
}
