import { motion, useReducedMotion } from 'framer-motion';

import { cn } from '@/lib/utils';

import type { LucideIcon } from 'lucide-react';

export type ListingFact = {
  id: string;
  icon: LucideIcon;
  label: string;
  value: string;
  /** Second line under the value, for a short qualifier. */
  note?: string | null;
};

type Props = {
  facts: ListingFact[];
  motionDelay?: number;
  className?: string;
};

function FactRow({ fact }: { fact: ListingFact }) {
  const Icon = fact.icon;

  return (
    <div className="flex min-w-0 items-start gap-3">
      <div className="bg-muted mt-0.5 shrink-0 rounded-full p-2">
        <Icon className="text-muted-foreground size-4" aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="text-muted-foreground text-[13px] md:text-sm">{fact.label}</p>
        <p className="text-foreground text-[15px] font-semibold md:text-base">{fact.value}</p>
        {fact.note ? (
          <p className="text-muted-foreground mt-0.5 text-sm leading-snug">{fact.note}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Grouped listing facts in one bordered panel. Detail pages use this for every
 * fact group so stats, stay times and dimensions read as the same kind of box.
 */
export function ListingFactPanel({ facts, motionDelay = 0.3, className }: Props) {
  const reduceMotion = useReducedMotion();
  if (facts.length === 0) return null;

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduceMotion ? 0 : motionDelay }}
      className={cn(
        'border-border bg-card @xs:grid-cols-2 @md:gap-x-6 @md:gap-y-5 @md:p-5 @2xl:grid-cols-3 grid grid-cols-1 gap-4 rounded-2xl border p-4',
        className
      )}
    >
      {facts.map((fact) => (
        <FactRow key={fact.id} fact={fact} />
      ))}
    </motion.div>
  );
}
