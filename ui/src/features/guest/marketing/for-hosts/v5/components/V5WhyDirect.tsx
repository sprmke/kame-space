import { useLayoutEffect, useRef, useState } from 'react';

import { motion } from 'framer-motion';
import { Check } from 'lucide-react';

import {
  V5Heading,
  V5_SECTION_Y,
} from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import { v5Channels } from '@/features/guest/marketing/for-hosts/v5/data/hostLandingV5';

import { KameMascotImage } from '@/components/branding/KameMascotImage';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

const { channels, modules } = v5Channels;
const EASE = [0.16, 1, 0.3, 1] as const;
/** One sync beat: a pulse leaves the channel, reaches Kame at ~60%, then the hub rings. */
const BEAT = 2.2;
const ARRIVE = 0.6;
/** Height of the bracket between the channel row and the hub (lg and up). */
const RAIL_H = 80;
const CORNER = 14;

/**
 * Orthogonal route from a channel's bottom edge to the hub: down, along a shared rail, then
 * down a single trunk. Every channel shares the rail and trunk, so the idle links read as one
 * clean bracket instead of a fan of stretched curves.
 */
function routeTo(x: number, cx: number): string {
  const mid = RAIL_H / 2;
  const dx = Math.abs(x - cx);
  if (dx < 1) return `M ${cx} 0 V ${RAIL_H}`;
  const r = Math.min(CORNER, dx / 2);
  const dir = x < cx ? 1 : -1;
  return [
    `M ${x} 0`,
    `V ${mid - r}`,
    `Q ${x} ${mid} ${x + dir * r} ${mid}`,
    `H ${cx - dir * r}`,
    `Q ${cx} ${mid} ${cx} ${mid + r}`,
    `V ${RAIL_H}`,
  ].join(' ');
}

/** Channel centers measured against the bracket, so routes start under each button. */
function useChannelCenters() {
  const railRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [geometry, setGeometry] = useState<{ width: number; xs: number[] } | null>(null);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const measure = () => {
      const box = rail.getBoundingClientRect();
      if (box.width === 0) return;
      const xs = chipRefs.current.map((chip) => {
        const chipBox = chip?.getBoundingClientRect();
        return chipBox ? chipBox.left + chipBox.width / 2 - box.left : 0;
      });
      setGeometry({ width: box.width, xs });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => observer.disconnect();
  }, []);

  return { railRef, chipRefs, geometry };
}

function Bracket({
  geometry,
  active,
  soon,
  reduceMotion,
}: {
  geometry: { width: number; xs: number[] } | null;
  active: number;
  soon: boolean;
  reduceMotion: boolean;
}) {
  if (!geometry) return null;
  const cx = geometry.width / 2;
  const routes = geometry.xs.map((x) => routeTo(x, cx));
  const live = routes[active];

  return (
    <svg
      aria-hidden
      width={geometry.width}
      height={RAIL_H}
      viewBox={`0 0 ${geometry.width} ${RAIL_H}`}
      className="absolute inset-0 overflow-visible"
      fill="none"
    >
      {routes.map((d) => (
        <path key={d} d={d} className="stroke-border" strokeWidth={1.5} />
      ))}

      {soon ? (
        <path
          key={`soon-${active}`}
          d={live}
          className="stroke-primary"
          strokeWidth={2}
          strokeDasharray="3 6"
          strokeLinecap="round"
        />
      ) : (
        <>
          <motion.path
            key={`live-${active}`}
            d={live}
            className="stroke-primary"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduceMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.55, ease: EASE }}
          />
          {reduceMotion ? null : (
            <motion.path
              key={`pulse-${active}`}
              d={live}
              className="stroke-primary-strong"
              strokeWidth={4}
              strokeLinecap="round"
              initial={{ pathLength: 0.14, pathOffset: 0, opacity: 0 }}
              animate={{ pathOffset: [0, 0.86, 0.86], opacity: [0, 1, 0, 0] }}
              transition={{
                duration: BEAT,
                repeat: Infinity,
                delay: 0.45,
                pathOffset: {
                  duration: BEAT,
                  times: [0, ARRIVE, 1],
                  ease: [[0.45, 0, 0.25, 1], 'linear'],
                  repeat: Infinity,
                  delay: 0.45,
                },
                opacity: {
                  duration: BEAT,
                  times: [0, 0.08, ARRIVE, 1],
                  repeat: Infinity,
                  delay: 0.45,
                },
              }}
            />
          )}
        </>
      )}

      {geometry.xs.map((x, index) => (
        <circle
          key={x}
          cx={x}
          cy={0}
          r={3}
          strokeWidth={1.5}
          className={cn(
            'transition-colors duration-300',
            index === active ? 'fill-primary stroke-primary' : 'fill-background stroke-border'
          )}
        />
      ))}
    </svg>
  );
}

/** Phone and tablet stand-in for the bracket: one short line with a pulse on the same beat. */
function Drop({ live, reduceMotion }: { live: boolean; reduceMotion: boolean }) {
  return (
    <span aria-hidden className="bg-border relative mx-auto block h-8 w-px lg:hidden">
      {live && !reduceMotion ? (
        <motion.span
          className="bg-primary-strong absolute -left-px top-0 h-3 w-[3px] rounded-full"
          initial={{ y: -4, opacity: 0 }}
          animate={{ y: [-4, 26, 26], opacity: [0, 1, 0, 0] }}
          transition={{
            duration: BEAT,
            repeat: Infinity,
            delay: 0.45,
            y: { duration: BEAT, times: [0, ARRIVE, 1], repeat: Infinity, delay: 0.45 },
            opacity: {
              duration: BEAT,
              times: [0, 0.08, ARRIVE, 1],
              repeat: Infinity,
              delay: 0.45,
            },
          }}
        />
      ) : null}
    </span>
  );
}

/**
 * Channels into one workspace. Hosts keep Facebook, Airbnb, and the rest; picking a channel
 * shows what it keeps in sync inside Kame (calendar, bookings, inbox, money).
 */
export function V5WhyDirect() {
  const reduceMotion = usePrefersReducedMotion();
  const [active, setActive] = useState<number>(v5Channels.defaultChannel);
  const { railRef, chipRefs, geometry } = useChannelCenters();
  const channel = channels[active];
  const soon = Boolean(channel.soon);
  const fed = new Set(channel.feeds);
  let litOrder = 0;

  return (
    <section id="channels" className={cn('scroll-mt-20', V5_SECTION_Y)}>
      <div className="public-shell">
        <V5Heading title={v5Channels.title} lead={v5Channels.lead} align="center" />

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6, ease: EASE }}
          className="mx-auto mt-7 max-w-5xl lg:mt-9"
        >
          <div
            role="group"
            aria-label={v5Channels.channelsLabel}
            className="grid grid-cols-2 gap-2 lg:grid-cols-5 lg:gap-3"
          >
            {channels.map((item, index) => {
              const selected = index === active;
              const ItemIcon = item.icon;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    chipRefs.current[index] = node;
                  }}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActive(index)}
                  className={cn(
                    'focus-visible:ring-ring flex min-h-14 items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-[background-color,border-color,color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98]',
                    item.id === 'direct' && 'max-lg:col-span-2',
                    selected
                      ? 'border-primary-strong bg-primary-strong text-white'
                      : cn(
                          'bg-card text-foreground hover:border-primary/40',
                          item.soon ? 'border-dashed' : 'border-border'
                        )
                  )}
                >
                  <ItemIcon
                    className={cn(
                      'size-5 shrink-0 max-[359px]:hidden',
                      selected ? 'text-white' : 'text-primary'
                    )}
                    strokeWidth={2}
                    aria-hidden
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold leading-tight">
                      {item.name}
                    </span>
                    <span
                      className={cn(
                        'mt-0.5 block truncate text-xs leading-tight',
                        selected ? 'text-white' : 'text-muted-foreground'
                      )}
                    >
                      {item.status}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div ref={railRef} className="relative hidden lg:block" style={{ height: RAIL_H }}>
            <Bracket geometry={geometry} active={active} soon={soon} reduceMotion={reduceMotion} />
          </div>
          <Drop live={!soon} reduceMotion={reduceMotion} />

          {/* The hub sits on the workspace's top edge: everything below it is inside Kame. */}
          <div className="relative z-10 mx-auto w-fit">
            {soon || reduceMotion ? null : (
              <motion.span
                key={`ring-${active}`}
                aria-hidden
                className="border-primary absolute inset-0 rounded-full border-2"
                initial={{ opacity: 0, scale: 1 }}
                animate={{ opacity: [0, 0, 0.55, 0], scale: [1, 1, 1, 1.16] }}
                transition={{
                  duration: BEAT,
                  times: [0, ARRIVE - 0.04, ARRIVE, 1],
                  ease: 'easeOut',
                  repeat: Infinity,
                  delay: 0.45,
                }}
              />
            )}
            <div className="bg-primary-strong relative flex h-[60px] items-center gap-3 rounded-full pl-1.5 pr-5 text-white shadow-[0_12px_28px_-12px_rgba(0,0,0,0.45)]">
              {/* The sync bust is drawn for a round frame, so it fills the circle edge to edge. */}
              <span className="size-12 shrink-0 overflow-hidden rounded-full bg-white/15">
                <KameMascotImage pose="v5-sync" lazy />
              </span>
              <span>
                <span className="block text-sm font-bold leading-tight">{v5Channels.hubName}</span>
                <span className="block text-xs leading-tight text-white">{v5Channels.hubLine}</span>
              </span>
            </div>
          </div>

          {/* -mt-[30px] is half the 60px hub, so the hub straddles the workspace's top edge. */}
          <div className="border-border bg-card -mt-[30px] overflow-hidden rounded-2xl border">
            <ul className="bg-border grid grid-cols-2 gap-px md:grid-cols-4">
              {modules.map((item) => {
                const on = fed.has(item.id);
                const delay = on && !reduceMotion ? 180 + litOrder++ * 80 : 0;
                const ItemIcon = item.icon;
                return (
                  <li
                    key={item.id}
                    className="bg-card relative px-4 pb-4 pt-12 sm:px-5 sm:pb-5 max-md:[&:nth-child(n+3)]:pt-4"
                  >
                    {/* Opaque cell + tint layer, so the hairline grid never shows through. */}
                    <span
                      aria-hidden
                      style={{ transitionDelay: `${delay}ms` }}
                      className={cn(
                        'bg-primary/[0.07] absolute inset-0 transition-opacity duration-500',
                        on ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                    <span className="relative flex items-center justify-between">
                      <span
                        style={{ transitionDelay: `${delay}ms` }}
                        className={cn(
                          'flex size-9 items-center justify-center rounded-xl border transition-colors duration-500',
                          on && !soon && 'border-primary-strong bg-primary-strong text-white',
                          on && soon && 'border-primary text-primary bg-card border-dashed',
                          !on && 'bg-muted text-muted-foreground border-transparent'
                        )}
                      >
                        <ItemIcon className="size-4" strokeWidth={2} aria-hidden />
                      </span>
                      <Check
                        style={{ transitionDelay: `${delay}ms` }}
                        className={cn(
                          'text-primary size-4 transition-[opacity,transform] duration-300',
                          on && !soon ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                        )}
                        strokeWidth={2.5}
                        aria-hidden
                      />
                    </span>
                    <p className="text-foreground relative mt-3 text-sm font-bold">{item.name}</p>
                    <p className="text-muted-foreground relative mt-0.5 text-xs leading-snug sm:text-[13px]">
                      {item.line}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
