import type { CSSProperties } from 'react';

import { ADMIN_MODULE_PRICING_LABEL } from '@/features/dashboard/bookings/lib/adminModuleLabels';

import {
  ArrowLeftRight,
  CalendarCheck,
  Check,
  FileCheck2,
  FileSpreadsheet,
  Filter,
  Link2,
  Mail,
  Plus,
  RefreshCw,
  ScanLine,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useCurrentFrame } from 'remotion';

import {
  Btn,
  Card,
  CARD,
  CardHeader,
  Chip,
  type ChipTone,
  ease,
  Field,
  FilmScene,
  TourPointer,
  Toggle,
  MonthGrid,
  popIn,
  reveal,
  Segmented,
  typewriter,
} from '@/features/guest/marketing/for-hosts/components/film/FilmPrimitives';
import { FilmShell } from '@/features/guest/marketing/for-hosts/components/film/FilmShell';

import { cn } from '@/lib/utils';

/* ---------------- Booking workflow ---------------- */

/** Canonical lifecycle — STATUS_LABELS in features/dashboard/bookings/lib/bookingStatus.ts */
const STAGES: { label: string; tone: ChipTone }[] = [
  { label: 'Pending Review', tone: 'amber' },
  { label: 'Pending Documents', tone: 'sky' },
  { label: 'Ready for Check-in', tone: 'emerald' },
  { label: 'Ready for Check-out', tone: 'violet' },
  { label: 'Pending SD Refund', tone: 'amber' },
  { label: 'Completed', tone: 'muted' },
];

const AUTOMATIONS = [
  {
    at: 34,
    icon: ScanLine,
    text: 'Payment receipt checked by AI',
    meta: 'Amount and reference match',
  },
  { at: 66, icon: FileCheck2, text: 'Guest form PDF created', meta: 'Sent to building admin' },
  { at: 98, icon: CalendarCheck, text: 'Calendar updated', meta: 'Oct 14 – 17 marked booked' },
  { at: 130, icon: Mail, text: 'Check-in details emailed', meta: 'To kyle.santos@gmail.com' },
];

export function BookingWorkflowScene() {
  const frame = useCurrentFrame();
  const stage = frame < 52 ? 0 : frame < 112 ? 1 : 2;
  const current = STAGES[stage];
  const stageProgress = ease(frame, 52, 72) + ease(frame, 112, 132);

  return (
    <FilmScene>
      <FilmShell
        context="property"
        active="Bookings"
        title="Kyle Santos"
        subtitle="Oct 14 – 17 · 3 nights · 2 guests · ₱10,600"
        actions={
          <>
            <Chip tone={current.tone} className="px-3 py-1.5 text-[13px]">
              {current.label}
            </Chip>
            <Btn variant="primary" clickAt={stage === 0 ? 48 : stage === 1 ? 108 : undefined}>
              {stage === 0
                ? 'Proceed to Pending Documents'
                : stage === 1
                  ? 'Proceed to Ready for Check-in'
                  : 'View check-in details'}
            </Btn>
          </>
        }
      >
        <div className="grid grid-cols-[1fr_1.15fr] gap-4">
          <Card style={reveal(frame, 4)}>
            <CardHeader title="Status" description="Booking progress" />
            <div className="relative ml-1">
              <div className="bg-border absolute bottom-3 left-[11px] top-3 w-0.5" />
              <div
                className="bg-primary absolute left-[11px] top-3 w-0.5"
                style={{ height: `${(stageProgress / STAGES.length) * 100}%` }}
              />
              {STAGES.map((item, index) => {
                const done = index < stage;
                const active = index === stage;
                return (
                  <div key={item.label} className="relative flex items-center gap-3.5 py-[9px]">
                    <span
                      className={cn(
                        'z-[1] flex size-6 items-center justify-center rounded-full border-2',
                        done && 'border-primary bg-primary-strong text-primary-foreground',
                        active && 'border-primary bg-background',
                        !done && !active && 'border-border bg-background'
                      )}
                    >
                      {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
                    </span>
                    <span
                      className={cn(
                        'text-sm',
                        active ? 'text-foreground font-semibold' : 'text-muted-foreground'
                      )}
                    >
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card style={reveal(frame, 8)}>
            <CardHeader icon={Sparkles} title="Activity" />
            <div className="space-y-2.5">
              {AUTOMATIONS.map((item) => (
                <div
                  key={item.text}
                  className="border-border/70 bg-muted/30 relative flex items-center gap-3 rounded-xl border p-3"
                  style={reveal(frame, item.at, 12)}
                >
                  <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-lg">
                    <item.icon className="size-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground text-sm font-semibold">{item.text}</p>
                    <p className="text-muted-foreground text-xs">{item.meta}</p>
                  </div>

                  <Check
                    className="size-4 text-emerald-600 dark:text-emerald-400"
                    strokeWidth={3}
                  />
                </div>
              ))}
            </div>
          </Card>
        </div>
      </FilmShell>
    </FilmScene>
  );
}

/* ---------------- Board + manual booking ---------------- */

const COLUMNS: { label: string; tone: ChipTone; cards: { guest: string; dates: string }[] }[] = [
  {
    label: 'Pending Review',
    tone: 'amber',
    cards: [
      { guest: 'Ana Lim', dates: 'Oct 21 – 23' },
      { guest: 'Marco Cruz', dates: 'Oct 25 – 27' },
    ],
  },
  { label: 'Pending Documents', tone: 'sky', cards: [{ guest: 'Joy Tan', dates: 'Oct 19 – 20' }] },
  {
    label: 'Ready for Check-in',
    tone: 'emerald',
    cards: [
      { guest: 'Kyle Santos', dates: 'Oct 14 – 17' },
      { guest: 'Ria Gomez', dates: 'Oct 18 – 19' },
    ],
  },
  {
    label: 'Ready for Check-out',
    tone: 'violet',
    cards: [{ guest: 'Leo Uy', dates: 'Oct 11 – 14' }],
  },
];

function BoardCard({
  dragging,
  guest,
  dates,
  style,
}: {
  dragging?: boolean;
  guest: string;
  dates: string;
  style?: CSSProperties;
}) {
  return (
    <div className={cn(CARD, 'relative p-3.5')} style={style}>
      <p className="text-foreground text-sm font-semibold">{guest}</p>
      <p className="text-muted-foreground mt-0.5 text-xs">{dates} · Monaco 2604</p>
      {dragging ? <TourPointer at={34} hold={52} /> : null}
    </div>
  );
}

export function BookingsBoardScene() {
  const frame = useCurrentFrame();
  // Drag "Ana Lim" from Pending Review into Pending Documents.
  const drag = ease(frame, 38, 86);
  const dropped = frame >= 86;
  const dialog = frame >= 128;

  return (
    <FilmScene>
      <FilmShell
        context="property"
        active="Bookings"
        title="Bookings"
        subtitle="18 bookings in October"
        actions={
          <>
            <Segmented options={['Table', 'Kanban']} active="Kanban" />
            <Btn icon={Filter}>Filter</Btn>
            <Btn variant="primary" icon={Plus} clickAt={124}>
              New booking
            </Btn>
          </>
        }
      >
        <div className="grid grid-cols-4 gap-3">
          {COLUMNS.map((column, columnIndex) => (
            <div key={column.label} className="bg-muted/50 min-h-[520px] rounded-xl p-3">
              <div className="relative mb-3 flex items-center justify-between rounded-lg">
                <Chip tone={column.tone}>{column.label}</Chip>
                <span className="text-muted-foreground text-xs font-semibold tabular-nums">
                  {column.cards.length +
                    (columnIndex === 1 && dropped ? 1 : 0) -
                    (columnIndex === 0 && dropped ? 1 : 0)}
                </span>
              </div>
              <div className="space-y-2.5">
                {columnIndex === 1 && dropped ? (
                  <BoardCard guest="Ana Lim" dates="Oct 21 – 23" style={reveal(frame, 84, 4, 10)} />
                ) : null}
                {column.cards.map((card, cardIndex) => {
                  if (columnIndex === 0 && cardIndex === 0) {
                    if (dropped) return null;
                    const lifted = frame >= 34;
                    return (
                      <BoardCard
                        key={card.guest}
                        dragging
                        {...card}
                        style={{
                          position: 'relative',
                          zIndex: 20,
                          transform: `translate3d(${drag * 245}px, 0, 0) rotate(${lifted ? Math.sin(drag * Math.PI) * 3 : 0}deg)`,
                          boxShadow: lifted ? '0 18px 40px -12px rgb(15 23 42 / 0.35)' : undefined,
                        }}
                      />
                    );
                  }
                  return (
                    <BoardCard
                      key={card.guest}
                      {...card}
                      style={reveal(frame, 4 + cardIndex * 4)}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </FilmShell>

      {dialog ? (
        <>
          <div
            className="absolute inset-0 bg-slate-950/40"
            style={{ opacity: ease(frame, 128, 140) }}
          />
          <div
            className="border-border bg-card absolute left-[360px] top-[96px] w-[560px] rounded-2xl border p-6 shadow-2xl"
            style={popIn(frame, 130)}
          >
            <p className="text-foreground text-lg font-bold">New booking</p>
            <p className="text-muted-foreground text-sm">For walk-ins and phone bookings</p>
            <div className="mt-5 grid grid-cols-2 gap-4">
              <Field
                className="col-span-2"
                label="Guest name"
                value={typewriter('Paolo Reyes', frame, 146, 170)}
                caret={frame < 172}
              />
              <Field label="Check-in" value="Oct 29" />
              <Field label="Check-out" value="Oct 31" />
              <Field label="Guests" value="2 adults" />
              <Field label="Source" value="Phone" />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Btn>Cancel</Btn>
              <Btn variant="primary">Create booking</Btn>
            </div>
          </div>
        </>
      ) : null}
    </FilmScene>
  );
}

/* ---------------- AI data import ---------------- */

const MAPPINGS = [
  { from: 'Guest', to: 'Guest name' },
  { from: 'Arrival', to: 'Check-in date' },
  { from: 'Departure', to: 'Check-out date' },
  { from: 'Pax', to: 'Number of guests' },
  { from: 'Total PHP', to: 'Total amount' },
  { from: 'Mobile #', to: 'Phone number' },
];

export function DataImportScene() {
  const frame = useCurrentFrame();
  return (
    <FilmScene>
      <FilmShell
        context="property"
        active="Bookings"
        title="Import bookings"
        subtitle="Bring your past and upcoming stays"
      >
        <div className="grid grid-cols-[300px_1fr] gap-4">
          <Card style={reveal(frame, 2)}>
            <div className="border-primary/40 bg-primary/5 relative flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center">
              <Upload className="text-primary size-7" />
              <p className="text-foreground mt-3 text-sm font-semibold">Drop a spreadsheet</p>
              <TourPointer at={26} />
              <p className="text-muted-foreground mt-1 text-xs">CSV or Excel</p>
            </div>
            <div
              className="border-border mt-4 flex items-center gap-3 rounded-xl border p-3"
              style={reveal(frame, 30)}
            >
              <FileSpreadsheet className="size-8 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-foreground text-sm font-semibold">bookings-2026.xlsx</p>
                <p className="text-muted-foreground text-xs">127 rows</p>
              </div>
            </div>
          </Card>
          <Card style={reveal(frame, 6)}>
            <CardHeader
              icon={Sparkles}
              title="Match your columns"
              description="AI matched these for you. Change any you like."
            />
            <div className="space-y-2">
              {MAPPINGS.map((row, index) => {
                const at = 42 + index * 10;
                const matched = frame >= at + 8;
                return (
                  <div
                    key={row.from}
                    className="grid grid-cols-[1fr_28px_1.3fr] items-center gap-2"
                    style={reveal(frame, at - 6, 8)}
                  >
                    <span className="bg-muted text-foreground rounded-lg px-3 py-2 text-sm font-medium">
                      {row.from}
                    </span>
                    <ArrowLeftRight className="text-muted-foreground size-4 justify-self-center" />
                    <span
                      className={cn(
                        'relative flex h-9 items-center justify-between rounded-lg border px-3 text-sm',
                        matched
                          ? 'border-primary/40 bg-primary/5 text-foreground'
                          : 'border-border text-muted-foreground'
                      )}
                    >
                      {matched ? row.to : 'Matching…'}
                      {matched ? <Sparkles className="text-primary size-3.5" /> : null}
                    </span>
                  </div>
                );
              })}
            </div>
            <div
              className="relative mt-4 flex items-center gap-2 rounded-xl p-2"
              style={reveal(frame, 112)}
            >
              <Chip tone="emerald" icon={Check}>
                124 ready
              </Chip>
              <Chip tone="amber">3 need a look</Chip>
              <Btn variant="primary" className="ml-auto">
                Import 124 bookings
              </Btn>
            </div>
          </Card>
        </div>
      </FilmShell>
    </FilmScene>
  );
}

/* ---------------- Two-way Airbnb sync ---------------- */

export function ChannelSyncScene() {
  const frame = useCurrentFrame();
  const inbound = ease(frame, 49, 77);
  const outbound = ease(frame, 86, 114);
  return (
    <FilmScene>
      <FilmShell
        context="property"
        active={ADMIN_MODULE_PRICING_LABEL}
        title={ADMIN_MODULE_PRICING_LABEL}
        subtitle="Monaco 2604 · October 2026"
        actions={
          <>
            <Btn icon={RefreshCw} clickAt={30}>
              Channel sync
            </Btn>
            <Btn variant="primary">Smart Pricing</Btn>
          </>
        }
      >
        <Card className="opacity-70">
          <MonthGrid
            frame={frame}
            booked={[14, 15, 16, 21, 22]}
            guests={{ 14: 'Kyle S.', 21: 'Ana L.' }}
            blocked={[28]}
            cellHeight={64}
          />
        </Card>
      </FilmShell>

      {frame >= 34 ? (
        <>
          <div
            className="absolute inset-0 bg-slate-950/40"
            style={{ opacity: ease(frame, 34, 46) }}
          />
          <div
            className="border-border bg-card absolute left-[290px] top-[80px] w-[700px] rounded-2xl border p-6 shadow-2xl"
            style={popIn(frame, 34)}
          >
            <div className="flex items-center justify-between">
              <p className="text-foreground text-lg font-bold">Channel sync</p>
              <Chip tone="emerald" icon={Check}>
                Connected
              </Chip>
            </div>
            <div className="mt-6 flex items-center justify-between px-8">
              <div className="flex flex-col items-center gap-2">
                <span className="bg-primary-strong text-primary-foreground flex size-16 items-center justify-center rounded-2xl text-2xl font-black">
                  K
                </span>
                <span className="text-foreground text-sm font-semibold">Your calendar</span>
              </div>
              <div className="relative mx-6 h-16 flex-1">
                <div className="absolute inset-x-0 top-0 flex items-center justify-between border-y border-rose-400/30 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  <span>←</span>
                  Reservations
                  <span className="invisible">←</span>
                </div>
                <div className="border-primary/30 text-primary absolute inset-x-0 bottom-0 flex items-center justify-between border-y py-1 text-xs font-semibold">
                  <span className="invisible">→</span>
                  Booked dates
                  <span>→</span>
                </div>
                <span
                  className="absolute top-6 size-2 -translate-x-1/2 rounded-full bg-rose-500"
                  style={{
                    left: `${(1 - inbound) * 100}%`,
                    opacity: ease(frame, 49, 57) * (1 - ease(frame, 77, 87)),
                  }}
                />
                <span
                  className="bg-primary absolute bottom-0 size-2 -translate-x-1/2 rounded-full"
                  style={{
                    left: `${outbound * 100}%`,
                    opacity: ease(frame, 86, 94) * (1 - ease(frame, 114, 124)),
                  }}
                />
              </div>
              <div className="flex flex-col items-center gap-2">
                <span className="flex size-16 items-center justify-center rounded-2xl bg-rose-500 text-white">
                  <Link2 className="size-7" />
                </span>
                <span className="text-foreground text-sm font-semibold">Airbnb</span>
              </div>
            </div>
            <div className="border-border mt-5 flex items-center justify-between rounded-xl border px-3 py-2.5">
              <div>
                <p className="text-foreground text-sm font-semibold">Create bookings</p>
                <p className="text-muted-foreground text-xs">
                  Import reservations as Pending Review
                </p>
              </div>
              <Toggle on />
            </div>
            <div className="mt-3 space-y-2.5">
              {[
                {
                  at: 50,
                  text: 'New Airbnb reservation',
                  meta: 'Oct 21 – 23 · Pending Review',
                  tone: 'rose' as const,
                },
                {
                  at: 86,
                  text: 'Direct bookings in your export',
                  meta: 'Oct 14 – 17 · Kyle Santos',
                  tone: 'primary' as const,
                },
                {
                  at: 122,
                  text: 'Share the guest form',
                  meta: 'Copy the form link from the imported booking',
                  tone: 'primary' as const,
                },
              ].map((row) => (
                <div
                  key={row.text}
                  className="border-border relative flex items-center gap-3 rounded-xl border p-3"
                  style={reveal(frame, row.at, 12)}
                >
                  <Chip tone={row.tone}>
                    {row.at === 122
                      ? 'Next step'
                      : row.tone === 'rose'
                        ? 'From Airbnb'
                        : 'To Airbnb'}
                  </Chip>
                  <div>
                    <p className="text-foreground text-sm font-semibold">{row.text}</p>
                    <p className="text-muted-foreground text-xs">{row.meta}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </FilmScene>
  );
}
