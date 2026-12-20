import { useMemo, useState } from 'react';

import {
  buildResponsiveImage,
  DEFAULT_CARD_IMAGE_SIZES,
  storageTransformsEnabled,
} from '@/features/guest/marketing/shared/lib/responsiveImage';

import { cn } from '@/lib/utils';

interface MarketingImageProps {
  src: string;
  alt: string;
  fill?: boolean;
  className?: string;
  priority?: boolean;
  width?: number;
  height?: number;
  /** Rendered width hint for `srcset` selection (defaults to card grid sizes). */
  sizes?: string;
}

/**
 * Vite/React substitute for Next.js `Image` used by marketing components.
 * Adds a responsive `srcset` when the host supports resizing, falls back to the
 * original URL if a resized variant fails to load, and replaces a fully broken image
 * with a neutral placeholder so the browser's alt-text glyph never paints over a card
 * (Public Pages UX review, F-04).
 */
export function MarketingImage({
  src,
  alt,
  fill,
  className,
  priority,
  width,
  height,
  sizes,
}: MarketingImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const broken = brokenSrc === src;
  const responsive = useMemo(
    () => buildResponsiveImage(src, { storageTransforms: storageTransformsEnabled() }),
    [src]
  );
  const useResponsive = responsive != null && failedSrc !== src;

  const shared = {
    src: useResponsive ? responsive.src : src,
    srcSet: useResponsive ? responsive.srcSet : undefined,
    sizes: useResponsive ? (sizes ?? DEFAULT_CARD_IMAGE_SIZES) : undefined,
    alt,
    loading: priority ? ('eager' as const) : ('lazy' as const),
    fetchPriority: priority ? ('high' as const) : undefined,
    decoding: 'async' as const,
    onError: () => {
      if (useResponsive) setFailedSrc(src);
      else setBrokenSrc(src);
    },
  };

  if (broken) {
    return (
      <span
        role="img"
        aria-label={alt}
        style={fill ? undefined : { width, height }}
        className={cn(
          'from-muted to-muted/60 block bg-gradient-to-br',
          fill ? 'absolute inset-0 h-full w-full' : 'h-full w-full',
          className
        )}
      />
    );
  }

  // `alt` is in `shared`; the a11y rule cannot see through the spread, so it is repeated
  // explicitly for the linter and kept in one place for behaviour.
  if (fill) {
    return (
      <img {...shared} alt={alt} className={cn('absolute inset-0 h-full w-full', className)} />
    );
  }

  return <img {...shared} alt={alt} width={width} height={height} className={className} />;
}
