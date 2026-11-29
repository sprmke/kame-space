import type { ReactNode } from 'react';

import { Link } from 'react-router-dom';

import { ArrowRight } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Small label above a home section title. Same look in every section. */
export function SectionEyebrow({ children }: { children: ReactNode }) {
  return <p className="text-brand-ink text-sm font-semibold">{children}</p>;
}

/**
 * The home page's primary link: a filled pill with the arrow in its own circle.
 * `variant="outline"` is the quieter version for secondary links.
 */
export function ArrowPillLink({
  to,
  children,
  variant = 'solid',
  className,
}: {
  to: string;
  children: ReactNode;
  variant?: 'solid' | 'outline';
  className?: string;
}) {
  const solid = variant === 'solid';
  return (
    <Link
      to={to}
      className={cn(
        'focus-visible:ring-ring group inline-flex h-12 items-center justify-between gap-3 rounded-full pl-6 pr-1.5 text-[15px] font-semibold outline-none transition-[transform,background-color] duration-300 focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98]',
        solid
          ? 'bg-primary-strong text-primary-foreground hover:bg-primary-strong/90'
          : 'border-border bg-card text-foreground hover:bg-muted border',
        className
      )}
    >
      {children}
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5',
          solid ? 'bg-white/15' : 'bg-primary-strong text-primary-foreground'
        )}
      >
        <ArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}
