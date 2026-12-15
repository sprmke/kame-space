import {
  BedDouble,
  Eye,
  Facebook,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  Mic,
  PhoneCall,
  PhoneOff,
  Send,
  Sparkles,
  Star,
  Waves,
  Wifi,
} from 'lucide-react';
import { Img, Sequence, useCurrentFrame, Video } from 'remotion';

import {
  blink,
  Btn,
  Card,
  CARD,
  Chip,
  Field,
  FilmScene,
  PhoneFrame,
  PhotoTile,
  reveal,
  Segmented,
  Toggle,
  typewriter,
} from '@/features/guest/marketing/for-hosts/components/film/FilmPrimitives';
import {
  TURTLE_IDLE_POSTER_SRC,
  TURTLE_LOOP_VIDEO_SRC,
  TURTLE_PLATE_COLOR,
} from '@/features/guest/chat/components/voice/receptionistAvatarVideo';
import { FilmShell } from '@/features/guest/marketing/for-hosts/components/film/FilmShell';

import { cn } from '@/lib/utils';

/* ---------------- Guest inbox ---------------- */

const THREADS = [
  { name: 'Ana Lim', preview: 'Is parking available for…', channel: 'instagram', time: '2m' },
  { name: 'Marco Cruz', preview: 'Thanks! See you Friday', channel: 'facebook', time: '18m' },
  { name: 'Web visitor', preview: 'Do you allow pets?', channel: 'web', time: '1h' },
  { name: 'Joy Tan', preview: 'Uploaded my ID', channel: 'facebook', time: '3h' },
];

const CHANNEL_ICON = { instagram: Instagram, facebook: Facebook, web: Globe } as const;
const CHANNEL_TONE = {
  instagram: 'bg-pink-500/15 text-pink-600 dark:text-pink-300',
  facebook: 'bg-blue-500/15 text-blue-600 dark:text-blue-300',
  web: 'bg-primary/10 text-primary',
} as const;

const DRAFT =
  'Hi Ana! Yes, a parking slot is free for Oct 21 to 23 at ₱350 a night. Want me to add it to your booking?';

export function GuestInboxScene() {
  const frame = useCurrentFrame();
  const sent = frame >= 150;
  return (
    <FilmScene closeUp={{ at: 111, until: 148 }}>
      <FilmShell context="property" active="Inbox" dense>
        <div className={cn(CARD, 'flex h-[560px] overflow-hidden')}>
          <div className="border-border w-[300px] shrink-0 border-r">
            <div className="border-border flex items-center justify-between border-b px-4 py-3.5">
              <p className="text-foreground text-base font-semibold">Inbox</p>
              <span className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
                Auto-reply <Toggle on={false} />
              </span>
            </div>
            {THREADS.map((thread, index) => {
              const Icon = CHANNEL_ICON[thread.channel as keyof typeof CHANNEL_ICON];
              return (
                <div
                  key={thread.name}
                  className={cn(
                    'border-border/60 flex gap-3 border-b px-4 py-3.5',
                    index === 0 && 'bg-primary/5'
                  )}
                  style={reveal(frame, 2 + index * 4)}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-full',
                      CHANNEL_TONE[thread.channel as keyof typeof CHANNEL_TONE]
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between">
                      <p className="text-foreground text-sm font-semibold">{thread.name}</p>
                      <span className="text-muted-foreground text-xs">{thread.time}</span>
                    </div>
                    <p className="text-muted-foreground truncate text-xs">{thread.preview}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-1 flex-col">
            <div className="border-border flex items-center gap-3 border-b px-5 py-3">
              <p className="text-foreground text-base font-semibold">Ana Lim</p>
              <Chip tone="rose" icon={Instagram}>
                Instagram
              </Chip>
              <Chip tone="amber" className="ml-auto">
                Pending Review · Oct 21 – 23
              </Chip>
            </div>
            <div className="flex flex-1 flex-col justify-end gap-3 p-5">
              <div className="bg-muted text-foreground max-w-[420px] rounded-2xl rounded-bl-md px-4 py-2.5 text-sm">
                Hello! We just booked Monaco 2604 for Oct 21 to 23.
              </div>
              <div className="bg-primary/90 text-primary-foreground ml-auto max-w-[420px] rounded-2xl rounded-br-md px-4 py-2.5 text-sm">
                Welcome, Ana! We got it. Your guest form is next.
              </div>
              <div
                className="bg-muted text-foreground max-w-[420px] rounded-2xl rounded-bl-md px-4 py-2.5 text-sm"
                style={reveal(frame, 8)}
              >
                Hi! Is parking available for Oct 21 to 23? We’re bringing a car.
              </div>
              {sent ? (
                <div
                  className="bg-primary-strong text-primary-foreground relative ml-auto max-w-[460px] rounded-2xl rounded-br-md px-4 py-2.5 text-sm"
                  style={reveal(frame, 150, 12)}
                >
                  {DRAFT}
                </div>
              ) : null}
            </div>
            <div className="border-border border-t p-4">
              {sent ? (
                <div className="border-input text-muted-foreground flex h-11 items-center rounded-xl border px-4 text-sm">
                  Write a reply…
                </div>
              ) : (
                <div
                  data-film-focus
                  className="border-primary/40 bg-primary/5 rounded-xl border p-3.5"
                  style={reveal(frame, 30)}
                >
                  <p className="text-primary mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
                    <Sparkles className="size-3.5" /> AI suggested reply
                  </p>
                  <p className="text-foreground min-h-[42px] text-sm leading-relaxed">
                    {typewriter(DRAFT, frame, 40, 110)}
                    {frame < 112 ? (
                      <span
                        className="bg-primary ml-0.5 inline-block h-4 w-0.5 align-middle"
                        style={{ opacity: blink(frame) }}
                      />
                    ) : null}
                  </p>
                  <div className="mt-2.5 flex justify-end gap-2">
                    <Btn className="h-9">Edit</Btn>
                    <Btn variant="primary" icon={Send} className="h-9" clickAt={146}>
                      Send
                    </Btn>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </FilmShell>
    </FilmScene>
  );
}

/* ---------------- AI voice receptionist ---------------- */

const CALL_START = 48;
const HANDOFF = 194;
const CALL_LINES = [
  { at: 62, who: 'Guest', text: 'What time is check-in?' },
  { at: 100, who: 'Kame', text: 'Check-in starts at 2 PM.' },
  { at: 147, who: 'Guest', text: 'Can I check in earlier?' },
] as const;

export function AiReceptionistScene() {
  const frame = useCurrentFrame();
  const inCall = frame >= CALL_START && frame < HANDOFF;
  const handedOff = frame >= HANDOFF;
  const speaking = frame >= 100 && frame < 140;
  const status = handedOff
    ? 'Guest chat'
    : !inCall
      ? 'Voice call'
      : speaking
        ? 'Speaking'
        : 'Listening';

  return (
    <FilmScene>
      <div className="bg-primary/[0.04] flex h-full items-start justify-center gap-16 pt-12">
        <PhoneFrame className="h-[550px] w-[312px]" style={reveal(frame, 0, 14)}>
          <div className="flex h-full flex-col pt-9">
            <div className="border-border text-primary flex h-11 shrink-0 items-center justify-center gap-2 border-b text-xs font-bold uppercase tracking-widest">
              <span
                aria-hidden="true"
                className={cn('size-2 rounded-full', inCall ? 'bg-primary' : 'bg-border')}
              />
              {status}
            </div>
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4">
              {handedOff ? (
                <div
                  className="bg-card border-border relative w-full rounded-2xl border p-4 text-center"
                  style={reveal(frame, HANDOFF)}
                >
                  <MessageCircle className="text-primary mx-auto mb-3 size-9" />
                  <p className="text-lg font-semibold">Message host</p>
                  <div className="border-border text-muted-foreground mt-5 flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm">
                    Write a message
                    <Send className="text-primary size-4" />
                  </div>
                </div>
              ) : (
                <>
                  <div
                    className="border-primary/40 relative size-[188px] overflow-hidden rounded-full border-2"
                    style={{ backgroundColor: TURTLE_PLATE_COLOR }}
                  >
                    <Img
                      src={TURTLE_IDLE_POSTER_SRC}
                      className="absolute inset-0 size-full object-cover"
                      alt=""
                    />
                    {inCall ? (
                      <Sequence
                        from={CALL_START}
                        durationInFrames={HANDOFF - CALL_START}
                        layout="none"
                      >
                        <Video
                          src={TURTLE_LOOP_VIDEO_SRC}
                          muted
                          loop
                          className="absolute inset-0 size-full object-cover"
                          style={{ opacity: speaking ? 1 : 0.72 }}
                        />
                      </Sequence>
                    ) : null}
                  </div>
                  {inCall ? (
                    <div aria-hidden="true" className="flex h-8 items-center gap-1">
                      {Array.from({ length: 17 }, (_, index) => {
                        const range = speaking ? 22 : 9;
                        const height = 4 + Math.abs(Math.sin(frame / 4 + index * 0.8)) * range;
                        return (
                          <span
                            key={index}
                            className="bg-primary w-1.5 rounded-full"
                            style={{ height }}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-foreground text-center text-base font-semibold">
                      AI voice receptionist
                    </p>
                  )}
                </>
              )}
            </div>
            <div className="border-border flex h-[72px] shrink-0 items-center justify-center gap-2 border-t">
              {handedOff ? null : inCall ? (
                <>
                  <Btn clickAt={190}>Message host</Btn>
                  <span className="border-border grid size-10 place-items-center rounded-full border">
                    <Mic className="size-4" />
                  </span>
                  <span className="bg-destructive text-destructive-foreground grid size-10 place-items-center rounded-full">
                    <PhoneOff className="size-4" />
                  </span>
                </>
              ) : (
                <Btn variant="primary" icon={PhoneCall} clickAt={44}>
                  Start call
                </Btn>
              )}
            </div>
          </div>
        </PhoneFrame>
        <div className="w-[510px] pt-12">
          <p className="text-primary text-sm font-bold uppercase tracking-widest">Guest chat</p>
          <p className="text-foreground mt-2 text-[34px] font-bold leading-tight tracking-tight">
            A quick answer by voice
          </p>
          <div className="mt-7 space-y-3">
            {CALL_LINES.map((line) => (
              <div
                key={line.at}
                className={cn(
                  'relative max-w-[450px] rounded-2xl px-5 py-3 text-[18px] font-medium',
                  line.who === 'Guest'
                    ? 'bg-primary-strong text-primary-foreground ml-auto'
                    : 'bg-card text-foreground border-border border'
                )}
                style={reveal(frame, line.at, 10, 12)}
              >
                <p className="mb-1 text-xs font-semibold opacity-75">{line.who}</p>
                {line.text}
              </div>
            ))}
          </div>
          <div
            className="text-foreground mt-5 flex items-center gap-3 text-[17px] font-semibold"
            style={reveal(frame, HANDOFF, 10, 12)}
          >
            <MessageCircle className="text-primary size-5" />
            Continue with the host in chat
          </div>
        </div>
      </div>
    </FilmScene>
  );
}

/* ---------------- Public pages editor ---------------- */

const SECTIONS = ['Hero', 'About', 'Amenities', 'Gallery', 'Reviews', 'Location'];
const HEADLINE = 'Sunset views over Manila Bay';

export function PublicPagesScene() {
  const frame = useCurrentFrame();
  const typed = typewriter(HEADLINE, frame, 30, 92);
  return (
    <FilmScene>
      <FilmShell
        context="property"
        active="Public Pages"
        title="Public Pages"
        actions={
          <>
            <Segmented options={['Listing', 'Stay guide', 'Showcase']} active="Showcase" />
            <Btn icon={Eye}>View</Btn>
          </>
        }
      >
        <div className="grid grid-cols-[160px_1fr_1.25fr] gap-4">
          <Card className="p-2.5">
            {SECTIONS.map((section, index) => (
              <div
                key={section}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm font-medium',
                  index === 0 ? 'bg-primary/10 text-primary' : 'text-muted-foreground'
                )}
              >
                {section}
              </div>
            ))}
          </Card>
          <Card className="space-y-4">
            <Field label="Headline" value={typed} caret={frame < 96} />
            <Field
              multiline
              label="Subheading"
              value="A bright 1-bedroom with a pool, fast Wi-Fi, and a balcony made for slow mornings."
            />
            <Field label="Button" value="Book your stay" />
          </Card>
          <Card className="overflow-hidden p-0">
            <PhotoTile variant={2} className="h-[250px] rounded-none">
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <div className="absolute inset-x-5 bottom-5 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
                  Monaco 2604 · Pasay
                </p>
                <p className="mt-1 min-h-[34px] text-[26px] font-bold leading-tight">
                  {typed || ' '}
                </p>
                <span className="mt-3 inline-flex rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-slate-900">
                  Book your stay
                </span>
              </div>
            </PhotoTile>
            <div className="flex gap-4 p-5">
              {[
                [Waves, 'Pool'],
                [Wifi, 'Fast Wi-Fi'],
                [BedDouble, '1 bedroom'],
                [MapPin, 'Near MOA'],
              ].map(([Icon, label]) => {
                const I = Icon as typeof Waves;
                return (
                  <span
                    key={label as string}
                    className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium"
                  >
                    <I className="text-primary size-4" /> {label as string}
                  </span>
                );
              })}
            </div>
            <div className="border-border mx-5 flex items-center gap-1 border-t pt-4 text-sm">
              {[0, 1, 2, 3, 4].map((star) => (
                <Star key={star} className="size-4 fill-amber-400 text-amber-400" />
              ))}
              <span className="text-foreground ml-1 font-semibold">4.9</span>
              <span className="text-muted-foreground">· 128 reviews</span>
            </div>
          </Card>
        </div>
      </FilmShell>
    </FilmScene>
  );
}

/* ---------------- Email templates ---------------- */

const TEMPLATES = ['Booking received', 'Documents needed', 'Ready for check-in', 'Thank you'];

export function TemplatesScene() {
  const frame = useCurrentFrame();
  const preview = frame >= 96;
  const token = (text: string) => (
    <span className="bg-primary/10 text-primary rounded px-1.5 py-0.5 font-mono text-[12px] font-semibold">
      {text}
    </span>
  );
  return (
    <FilmScene>
      <FilmShell
        context="property"
        active="Templates"
        title="Templates"
        subtitle="Emails and stay guide"
        actions={
          <Segmented
            options={['Edit', 'Preview']}
            clicks={{ Preview: 92 }}
            active={preview ? 'Preview' : 'Edit'}
          />
        }
      >
        <div className="grid grid-cols-[240px_1fr] gap-4">
          <Card className="p-2.5">
            {TEMPLATES.map((template, index) => (
              <div
                key={template}
                className={cn(
                  'rounded-lg px-3 py-2.5 text-sm font-medium',
                  index === 2 ? 'bg-primary/10 text-primary' : 'text-foreground'
                )}
              >
                {template}
              </div>
            ))}
          </Card>
          <Card>
            <div className="border-border mb-4 border-b pb-4">
              <p className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
                Subject
              </p>
              <p className="text-foreground mt-1 text-base font-semibold">
                {preview ? (
                  'You’re all set for Monaco 2604, Kyle!'
                ) : (
                  <>
                    You’re all set for {token('{{propertyName}}')}, {token('{{guestName}}')}!
                  </>
                )}
              </p>
            </div>
            <div
              className="text-foreground space-y-3 text-[15px] leading-relaxed"
              key={preview ? 'p' : 'e'}
              style={reveal(frame, preview ? 96 : 0, 6, 12)}
            >
              <p>Hi {preview ? 'Kyle' : token('{{guestName}}')},</p>
              <p>
                Your stay is confirmed for {preview ? 'Oct 14 to 17' : token('{{stayDates}}')}.
                Check-in starts at {preview ? '2:00 PM' : token('{{checkInTime}}')}.
              </p>
              <p>Your stay guide has the Wi-Fi password, parking, and house rules.</p>
              <span className="bg-primary-strong text-primary-foreground inline-flex rounded-lg px-4 py-2 text-sm font-semibold">
                Open stay guide
              </span>
            </div>
          </Card>
        </div>
      </FilmShell>
    </FilmScene>
  );
}
