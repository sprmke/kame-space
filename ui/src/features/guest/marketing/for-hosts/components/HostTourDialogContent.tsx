import type { ReactNode } from 'react';

import { X } from 'lucide-react';

import { DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export interface HostTourDialogCopy {
  /** Screen-reader title; not shown. */
  title: string;
  /** Screen-reader description; not shown. */
  description: string;
  closeLabel: string;
}

/**
 * The one dialog frame for the dashboard tour. The hero's **Watch demo** dialog and the
 * player's own expand view both render through it, so they always look the same.
 *
 * There is no visible header or padding: the player card is the whole dialog and the close
 * button floats over the video, so the video gets every pixel. Children should be a player
 * card with `max-w-none` so it fills this frame.
 */
export function HostTourDialogContent({
  copy,
  children,
}: {
  copy: HostTourDialogCopy;
  children: ReactNode;
}) {
  return (
    <DialogContent
      showCloseButton={false}
      // Width cap: the 16:9 video plus ~11rem of card padding and controls fits in 94dvh.
      className="block max-h-[94dvh] w-[min(calc(100vw-1.5rem),80rem)] max-w-[max(20rem,calc((94dvh-11rem)*16/9))] overflow-y-auto rounded-[1.4rem] border-0 bg-transparent p-0 shadow-none sm:max-w-[max(20rem,calc((94dvh-11rem)*16/9))] sm:rounded-[2rem] sm:p-0"
    >
      <DialogTitle className="sr-only">{copy.title}</DialogTitle>
      <DialogDescription className="sr-only">{copy.description}</DialogDescription>
      {children}
      <DialogClose
        className="focus-visible:ring-primary/40 absolute right-4 top-4 z-10 flex size-11 items-center justify-center rounded-full border border-white/50 bg-white/80 text-slate-700 shadow-sm backdrop-blur-md transition-[background-color,color,box-shadow] hover:bg-white hover:text-slate-950 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 sm:right-6 sm:top-6 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-white"
        aria-label={copy.closeLabel}
      >
        <X className="size-5" strokeWidth={2.25} aria-hidden />
      </DialogClose>
    </DialogContent>
  );
}
