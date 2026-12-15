import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

import { Easing, Img, interpolate, useCurrentFrame } from 'remotion';

import { cn } from '@/lib/utils';

import type { LucideIcon } from 'lucide-react';

/**
 * The assembler wraps every scene with its own chapter length so scenes can pace their
 * outro without prop drilling (`useVideoConfig` only returns the whole composition length
 * inside a `TransitionSeries.Sequence`).
 */
export const SceneDurationContext = createContext(210);
export const useSceneDuration = () => useContext(SceneDurationContext);

/** Native composition size. Scenes lay out at real app scale inside this window. */
export const FILM_WIDTH = 1280;
export const FILM_HEIGHT = 720;

/* ------------------------------------------------------------------ *
 * Motion helpers
 *
 * Everything is a monotonic ease-out: no springs with overshoot, no
 * discrete stepping, no CSS keyframe animations (the Remotion player
 * cannot drive those frame-accurately). Elements settle and hold still.
 * ------------------------------------------------------------------ */

export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

/** Eased 0 → 1 progress between two frames. */
export function ease(frame: number, a: number, b: number, easing = EASE_OUT): number {
  return interpolate(frame, [a, Math.max(a + 1, b)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing,
  });
}

/** Fade + small one-time rise, then dead still. */
export function reveal(frame: number, delay = 0, distance = 10, duration = 18): CSSProperties {
  const p = ease(frame, delay, delay + duration);
  if (p >= 1) return { opacity: 1 };
  return {
    opacity: p,
    transform: `translate3d(0, ${(1 - p) * distance}px, 0)`,
    willChange: 'opacity, transform',
  };
}

/** Fade + gentle scale-in (dialogs, popovers, generated results). */
export function popIn(frame: number, delay = 0, duration = 16): CSSProperties {
  const p = ease(frame, delay, delay + duration);
  if (p >= 1) return { opacity: 1 };
  return {
    opacity: p,
    transform: `scale(${0.96 + p * 0.04})`,
    willChange: 'opacity, transform',
  };
}

/** Count a number up to `value`. Large values are quantised so trailing digits do not churn. */
export function countTo(frame: number, value: number, delay = 0, duration = 40): number {
  const raw = interpolate(frame, [delay, delay + duration], [0, value], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const q = Math.abs(value) >= 10000 ? 50 : Math.abs(value) >= 1000 ? 10 : 1;
  return frame >= delay + duration ? value : Math.round(raw / q) * q;
}

export function peso(value: number): string {
  return `₱${value.toLocaleString('en-PH')}`;
}

/** Frame-driven caret blink (0 / 1). */
export function blink(frame: number, period = 16): number {
  return frame % period < period / 2 ? 1 : 0;
}

/** Substring typewriter. */
export function typewriter(text: string, frame: number, startFrame: number, endFrame: number) {
  const p = interpolate(frame, [startFrame, endFrame], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return text.slice(0, Math.floor(text.length * p));
}

/* ------------------------------------------------------------------ *
 * Stage + camera
 * ------------------------------------------------------------------ */

export const FilmCameraMotionContext = createContext(true);

const OVERVIEW_SCALE = 0.9;
const CLOSE_UP_SCALE = 1.32;
const CAMERA_MARGIN = 36;
const CAMERA_MOVE_FRAMES = 12;

interface CloseUp {
  /** Frame at which the camera finishes moving in. */
  at: number;
  /** Frame at which the camera starts moving back out. */
  until: number;
}

interface CameraPose {
  scale: number;
  tx: number;
  ty: number;
}

function measureCloseUp(viewport: HTMLElement, target: HTMLElement): CameraPose | undefined {
  const view = viewport.getBoundingClientRect();
  const region = target.getBoundingClientRect();
  if (!view.width || !view.height || !region.width || !region.height) return;
  // Convert display pixels back to the composition. The player and camera
  // both scale the window and its target by the same amount.
  const x = ((region.left + region.width / 2 - view.left) / view.width) * FILM_WIDTH;
  const y = ((region.top + region.height / 2 - view.top) / view.height) * FILM_HEIGHT;
  const width = (region.width / view.width) * FILM_WIDTH;
  const height = (region.height / view.height) * FILM_HEIGHT;
  const scale = Math.min(
    CLOSE_UP_SCALE,
    (FILM_WIDTH - 2 * CAMERA_MARGIN) / width,
    (FILM_HEIGHT - 2 * CAMERA_MARGIN) / height
  );
  const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
  const cx = FILM_WIDTH / 2;
  const cy = FILM_HEIGHT / 2;

  return {
    scale,
    tx: clamp((cx - x) * scale, cx * Math.max(0, scale - 1)),
    ty: clamp((cy - y) * scale, cy * Math.max(0, scale - 1)),
  };
}

/** The whole window is the default. An opt-in close-up frames a marked, mounted panel. */
export function FilmScene({ closeUp, children }: { closeUp?: CloseUp; children: ReactNode }) {
  const frame = useCurrentFrame();
  const cameraMotion = useContext(FilmCameraMotionContext);
  const windowRef = useRef<HTMLDivElement>(null);
  const [focusPose, setFocusPose] = useState<CameraPose>();
  const active = Boolean(
    cameraMotion &&
    closeUp &&
    frame >= closeUp.at - CAMERA_MOVE_FRAMES &&
    frame < closeUp.until + CAMERA_MOVE_FRAMES
  );

  useLayoutEffect(() => {
    if (!active) return;
    const viewport = windowRef.current;
    const target = viewport?.querySelector<HTMLElement>('[data-film-focus]');
    if (!viewport || !target) return;

    const measure = () => {
      const pose = measureCloseUp(viewport, target);
      if (pose) setFocusPose(pose);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => observer.disconnect();
  }, [active]);

  const progress =
    active && closeUp && focusPose
      ? ease(frame, closeUp.at - CAMERA_MOVE_FRAMES, closeUp.at, EASE_IN_OUT) *
        (1 - ease(frame, closeUp.until, closeUp.until + CAMERA_MOVE_FRAMES, EASE_IN_OUT))
      : 0;
  const scale = OVERVIEW_SCALE + ((focusPose?.scale ?? OVERVIEW_SCALE) - OVERVIEW_SCALE) * progress;
  const tx = (focusPose?.tx ?? 0) * progress;
  const ty = (focusPose?.ty ?? 0) * progress;

  return (
    <div
      className="bg-muted absolute inset-0 overflow-hidden"
      style={{
        // Static gradients instead of `blur-3xl` blobs: same glow, no filter cost under a moving layer.
        backgroundImage:
          'radial-gradient(520px circle at 0% 0%, hsl(var(--primary) / 0.12), transparent 70%), radial-gradient(560px circle at 100% 100%, hsl(var(--primary) / 0.07), transparent 70%)',
      }}
    >
      <div
        ref={windowRef}
        data-film-window
        className="border-border bg-background absolute left-0 top-0 overflow-hidden rounded-[18px] border shadow-[0_30px_80px_-20px_rgb(15_23_42_/_0.35)]"
        style={{
          width: FILM_WIDTH,
          height: FILM_HEIGHT,
          transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`,
          transformOrigin: '50% 50%',
          willChange: cameraMotion && closeUp ? 'transform' : undefined,
          backfaceVisibility: 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Position the pointer inside a control so its tip tracks the center through camera moves. */
export function TourPointer({ at, hold = 12 }: { at: number; hold?: number }) {
  const frame = useCurrentFrame();
  if (frame < at - 18 || frame >= at + hold) return null;

  const approach = ease(frame, at - 18, at, EASE_IN_OUT);
  const opacity = ease(frame, at - 18, at - 12) * (1 - ease(frame, at + hold - 5, at + hold));

  return (
    <span
      aria-hidden="true"
      data-tour-pointer={frame >= at ? 'contact' : 'approach'}
      className="pointer-events-none absolute left-1/2 top-1/2 z-50"
      style={{
        opacity,
        transform: `translate3d(${(1 - approach) * 38}px, ${(1 - approach) * 28}px, 0)`,
      }}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 26 26"
        className="absolute -left-[4px] -top-0.5 drop-shadow-md"
      >
        <path
          d="M4 2l7 18 2.5-7.5L21 10 4 2z"
          className="fill-slate-900 stroke-white dark:fill-white dark:stroke-slate-900"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Surfaces — app design tokens, no breakpoint variants (the player is
 * scaled, so viewport media queries would restyle the film on phones).
 * ------------------------------------------------------------------ */

export const CARD = 'rounded-xl border border-border bg-card text-card-foreground shadow-card';

export function Card({
  children,
  className,
  style,
}: {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={cn(CARD, 'p-5', className)} style={style}>
      {children}
    </div>
  );
}

/** Mirrors `AdminSurfaceCardHeader` at desktop size. */
export function CardHeader({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3.5 flex items-start justify-between gap-3">
      <div className="flex items-start gap-2.5">
        {Icon ? (
          <span className="border-border/45 bg-muted/50 inline-flex size-10 shrink-0 items-center justify-center rounded-xl border">
            <Icon className="text-muted-foreground size-5" />
          </span>
        ) : null}
        <div className="flex min-h-10 flex-col justify-center">
          <p className="text-foreground text-base font-semibold leading-none tracking-tight">
            {title}
          </p>
          {description ? (
            <p className="text-muted-foreground mt-1.5 text-[13px]">{description}</p>
          ) : null}
        </div>
      </div>
      {action}
    </div>
  );
}

/** Mirrors `StatCard`: muted icon well, label, value, period delta. */
export function Kpi({
  title,
  value,
  icon: Icon,
  change,
  style,
}: {
  title: string;
  value: string;
  icon: LucideIcon;
  change?: string;
  style?: CSSProperties;
}) {
  const negative = change?.startsWith('-');
  return (
    <div className={cn(CARD, 'p-5')} style={style}>
      <div className="flex items-start justify-between">
        <p className="text-muted-foreground text-[13px] font-medium">{title}</p>
        <span className="bg-muted flex size-9 items-center justify-center rounded-lg">
          <Icon className="text-muted-foreground size-[18px]" />
        </span>
      </div>
      <p className="text-foreground -mt-1 text-[26px] font-bold tabular-nums tracking-tight">
        {value}
      </p>
      {change ? (
        <p className="mt-1.5 text-[12px]">
          <span
            className={cn(
              'font-semibold',
              negative
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            )}
          >
            {change}
          </span>
          <span className="text-muted-foreground"> vs last period</span>
        </p>
      ) : null}
    </div>
  );
}

const CHIP_TONES = {
  primary: 'bg-primary/10 text-primary',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  muted: 'bg-muted text-muted-foreground',
} as const;

export type ChipTone = keyof typeof CHIP_TONES;

export function Chip({
  tone = 'muted',
  children,
  className,
  icon: Icon,
}: {
  tone?: ChipTone;
  children: ReactNode;
  className?: string;
  icon?: LucideIcon;
}) {
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold',
        CHIP_TONES[tone],
        className
      )}
    >
      {Icon ? <Icon className="size-3.5" /> : null}
      {children}
    </span>
  );
}

/** Mirrors the shadcn button sizes used in page headers. */
export function Btn({
  children,
  icon: Icon,
  variant = 'outline',
  className,
  style,
  clickAt,
}: {
  children?: ReactNode;
  icon?: LucideIcon;
  variant?: 'primary' | 'outline' | 'ghost';
  className?: string;
  style?: CSSProperties;
  clickAt?: number;
}) {
  return (
    <span
      className={cn(
        'relative inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-semibold',
        variant === 'primary' && 'bg-primary-strong text-primary-foreground shadow-sm',
        variant === 'outline' && 'border-border bg-background text-foreground border shadow-sm',
        variant === 'ghost' && 'text-muted-foreground',
        className
      )}
      style={style}
    >
      {Icon ? <Icon className="size-4" /> : null}
      {children}
      {clickAt == null ? null : <TourPointer at={clickAt} />}
    </span>
  );
}

/** Segmented control (tabs / toggles). */
export function Segmented({
  options,
  active,
  className,
  fill,
  clicks,
}: {
  options: string[];
  active: string;
  className?: string;
  /** Stretch to the container width with equal segments. */
  fill?: boolean;
  clicks?: Partial<Record<string, number>>;
}) {
  return (
    <div className={cn('bg-muted inline-flex rounded-lg p-1', fill && 'flex w-full', className)}>
      {options.map((option) => (
        <span
          key={option}
          className={cn(
            'relative rounded-md px-3 py-1.5 text-[13px] font-semibold',
            fill && 'flex-1 text-center',
            option === active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
          )}
        >
          {option}
          {clicks?.[option] == null ? null : <TourPointer at={clicks[option]} />}
        </span>
      ))}
    </div>
  );
}

export function TierPill({ tier }: { tier: string }) {
  return (
    <span className="border-primary/25 bg-primary/10 text-primary rounded-full border px-2 py-0.5 text-[11px] font-bold">
      {tier}
    </span>
  );
}

/** Settings-style field: label + input box. */
export function Field({
  label,
  value,
  className,
  multiline,
  caret,
}: {
  label: string;
  value: ReactNode;
  className?: string;
  multiline?: boolean;
  caret?: boolean;
}) {
  const frame = useCurrentFrame();
  return (
    <div className={className}>
      <p className="text-foreground mb-1.5 text-[13px] font-medium">{label}</p>
      <div
        className={cn(
          'border-input bg-background text-foreground rounded-lg border px-3 text-sm',
          multiline ? 'min-h-[76px] py-2.5 leading-relaxed' : 'flex h-10 items-center'
        )}
      >
        <span>{value}</span>
        {caret ? (
          <span
            className="bg-primary ml-0.5 inline-block h-4 w-0.5 align-middle"
            style={{ opacity: blink(frame) }}
          />
        ) : null}
      </div>
    </div>
  );
}

export function Toggle({ on, clickAt }: { on: boolean; clickAt?: number }) {
  return (
    <span
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-none',
        on ? 'bg-primary' : 'bg-muted-foreground/30'
      )}
    >
      <span
        className="absolute top-0.5 size-5 rounded-full bg-white shadow-sm"
        style={{ left: on ? 22 : 2 }}
      />
      {clickAt == null ? null : <TourPointer at={clickAt} />}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Charts + calendar
 * ------------------------------------------------------------------ */

export function AreaChart({
  points,
  frame,
  startFrame = 10,
  endFrame = 54,
  width = 520,
  height = 180,
}: {
  points: number[];
  frame: number;
  startFrame?: number;
  endFrame?: number;
  width?: number;
  height?: number;
}) {
  const rawId = useId().replace(/[:]/g, '');
  const fillId = `film-area-${rawId}`;
  const clipId = `film-clip-${rawId}`;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const stepX = width / (points.length - 1);
  const coords = points.map((value, index) => {
    const x = index * stepX;
    const y = height - ((value - min) / (max - min || 1)) * (height - 12) - 4;
    return [x, y] as const;
  });
  // Smooth monotone-ish curve via midpoint quadratic segments.
  let linePath = `M${coords[0][0]},${coords[0][1]}`;
  for (let i = 1; i < coords.length; i += 1) {
    const [px, py] = coords[i - 1];
    const [x, y] = coords[i];
    const mx = (px + x) / 2;
    linePath += ` C${mx},${py} ${mx},${y} ${x},${y}`;
  }
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;
  const p = ease(frame, startFrame, endFrame, EASE_IN_OUT);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.22" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={Math.max(0.001, width * p)} height={height} />
        </clipPath>
      </defs>
      {[0.25, 0.5, 0.75].map((line) => (
        <line
          key={line}
          x1="0"
          x2={width}
          y1={height * line}
          y2={height * line}
          stroke="hsl(var(--border))"
          strokeDasharray="4 4"
        />
      ))}
      <g clipPath={`url(#${clipId})`}>
        <path d={areaPath} fill={`url(#${fillId})`} />
        <path
          d={linePath}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function BarChart({
  data,
  frame,
  startFrame = 8,
  height = 160,
  labels,
}: {
  data: number[];
  frame: number;
  startFrame?: number;
  height?: number;
  labels?: string[];
}) {
  const max = Math.max(...data, 1);
  return (
    <div>
      <div className="flex items-end gap-2.5" style={{ height }}>
        {data.map((value, index) => {
          const p = ease(frame, startFrame + index * 3, startFrame + 30 + index * 3);
          return (
            <div key={index} className="flex flex-1 items-end">
              <div
                className="bg-primary/80 w-full rounded-t-md"
                style={{ height: Math.max(2, (value / max) * (height - 8) * p) }}
              />
            </div>
          );
        })}
      </div>
      {labels ? (
        <div className="mt-2 flex gap-2.5">
          {labels.map((label) => (
            <span key={label} className="text-muted-foreground flex-1 text-center text-[11px]">
              {label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Donut({
  segments,
  frame,
  startFrame = 10,
  center,
  caption,
  size = 150,
}: {
  segments: { value: number; color: string }[];
  frame: number;
  startFrame?: number;
  center: string;
  caption?: string;
  size?: number;
}) {
  const sum = segments.reduce((acc, segment) => acc + segment.value, 0) || 1;
  const radius = size / 2 - 12;
  const circumference = 2 * Math.PI * radius;
  const sweep = ease(frame, startFrame, startFrame + 40);
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="hsl(var(--muted))"
          strokeWidth={16}
        />
        {segments.map((segment, index) => {
          const dash = (segment.value / sum) * sweep * circumference;
          const el = (
            <circle
              key={index}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth={16}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-foreground text-xl font-bold tabular-nums">{center}</span>
        {caption ? <span className="text-muted-foreground text-[11px]">{caption}</span> : null}
      </div>
    </div>
  );
}

/** October 2026 starts on a Thursday (Mon-first grid column 3). */
const MONTH_OFFSET = 3;
const MONTH_DAYS = 31;

/** Mon-first weekday index (0 = Mon … 6 = Sun) for a date in the film's month. */
export function filmWeekday(date: number): number {
  return (MONTH_OFFSET + date - 1) % 7;
}

/** Default nightly rate: Fri/Sat nights cost more. */
export function filmNightlyRate(date: number): string {
  const day = filmWeekday(date);
  return day === 4 || day === 5 ? '₱4,200' : '₱3,200';
}

/** Month grid (October 2026) with booked stays, blocked days, and nightly prices. */
export function MonthGrid({
  frame,
  booked = [],
  blocked = [],
  smart = [],
  cellHeight = 62,
  priceFor = filmNightlyRate,
  guests = {},
}: {
  frame: number;
  booked?: number[];
  blocked?: number[];
  smart?: number[];
  cellHeight?: number;
  priceFor?: (date: number) => string;
  /** Guest label keyed by the first night of each stay. */
  guests?: Record<number, string>;
}) {
  const compact = cellHeight < 52;
  // Label for a pill: the stay's guest, even when the stay wraps onto a new week row.
  const stayGuest = (date: number) => {
    let start = date;
    while (guests[start] == null && booked.includes(start - 1)) start -= 1;
    return guests[start] ?? 'Guest';
  };
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
        <div key={day} className="text-muted-foreground pb-1 text-center text-[11px] font-semibold">
          {day}
        </div>
      ))}
      {Array.from({ length: 35 }, (_, index) => {
        const date = index - MONTH_OFFSET + 1;
        const appear = ease(frame, 4 + Math.floor(index / 7) * 3, 20 + Math.floor(index / 7) * 3);
        if (date < 1 || date > MONTH_DAYS) {
          return <div key={index} style={{ height: cellHeight, opacity: appear }} />;
        }
        const isBooked = booked.includes(date);
        const isRun =
          isBooked && booked.includes(date - 1) && index % 7 !== 0 && guests[date] == null;
        const isBlocked = blocked.includes(date);
        const isSmart = smart.includes(date);
        return (
          <div
            key={index}
            className={cn(
              'relative overflow-hidden rounded-lg border',
              isBlocked ? 'border-border bg-muted' : 'border-border/70 bg-card'
            )}
            style={{ height: cellHeight, opacity: appear }}
          >
            <span
              className={cn(
                'text-muted-foreground absolute left-1.5 top-1 font-semibold',
                compact ? 'text-[10px]' : 'text-[11px]'
              )}
            >
              {date}
            </span>
            {isBooked ? (
              <span
                className={cn(
                  'bg-primary-strong text-primary-foreground absolute bottom-1 flex items-center rounded-md px-1.5 font-semibold',
                  compact ? 'h-4 text-[9px]' : 'h-5 text-[10px]',
                  isRun ? '-left-2 right-1 rounded-l-none' : 'inset-x-1'
                )}
              >
                <span className="truncate">{isRun ? '' : stayGuest(date)}</span>
              </span>
            ) : isBlocked ? (
              <span className="text-muted-foreground absolute inset-x-1 bottom-1 text-center text-[10px] font-semibold">
                Blocked
              </span>
            ) : (
              <span
                className={cn(
                  'absolute bottom-1 right-1.5 flex items-center gap-1 font-semibold tabular-nums',
                  compact ? 'text-[10px]' : 'left-1.5 right-auto text-[12px]',
                  isSmart ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'
                )}
              >
                {priceFor(date)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Phone device mockup for Telegram, guest call, etc. */
export function PhoneFrame({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={cn(
        'border-foreground/90 bg-background relative h-[560px] w-[280px] overflow-hidden rounded-[44px] border-[7px] shadow-[0_30px_70px_-20px_rgb(15_23_42_/_0.45)]',
        className
      )}
      style={style}
    >
      <div className="bg-foreground/90 absolute left-1/2 top-2 z-10 h-6 w-24 -translate-x-1/2 rounded-full" />
      {children}
    </div>
  );
}

export function Toast({
  title,
  body,
  icon: Icon,
  style,
}: {
  title: string;
  body: string;
  icon: LucideIcon;
  style?: CSSProperties;
}) {
  return (
    <div className={cn(CARD, 'shadow-elevated flex w-[330px] items-start gap-3 p-4')} style={style}>
      <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-foreground text-sm font-semibold">{title}</p>
        <p className="text-muted-foreground mt-0.5 text-[13px] leading-snug">{body}</p>
      </div>
    </div>
  );
}

const SAMPLE_PHOTOS = [
  'photo-bright-living-before-960.webp',
  'photo-ready-bedroom-before-960.webp',
  'photo-golden-balcony-before-960.webp',
  'photo-blue-hour-pool-before-960.webp',
];

/** Local sample photos already credited in marketing/ai-studio/samples/CREDITS.md. */
export function PhotoTile({
  variant = 0,
  className,
  style,
  children,
}: {
  variant?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const photo = SAMPLE_PHOTOS[variant % SAMPLE_PHOTOS.length];
  return (
    <div className={cn('bg-muted relative overflow-hidden rounded-xl', className)} style={style}>
      <Img
        src={`/marketing/ai-studio/samples/photos/${photo}`}
        className="absolute inset-0 size-full object-cover"
        alt=""
      />
      {children}
    </div>
  );
}
