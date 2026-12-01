/**
 * Boundary check for a stay guide payload.
 *
 * `mapStayGuideData` reads `dto.property.*` directly, so a partial envelope (an empty
 * `{}` from an error path, an older server, a proxy that strips the body) used to crash
 * the guest page to the route error boundary instead of showing "this guide is not
 * available" (Public Pages UX review, F-14).
 */
import type { GuestStayGuideDto } from '@/features/guest/stay-guide/lib/api';

export function isGuestStayGuideDto(value: unknown): value is GuestStayGuideDto {
  if (!value || typeof value !== 'object') return false;
  const dto = value as Partial<GuestStayGuideDto>;
  const property = dto.property as Partial<GuestStayGuideDto['property']> | undefined;

  return Boolean(
    property &&
      typeof property.slug === 'string' &&
      Array.isArray(property.galleryImages) &&
      Array.isArray(property.images) &&
      dto.booking &&
      Array.isArray(dto.sections)
  );
}
