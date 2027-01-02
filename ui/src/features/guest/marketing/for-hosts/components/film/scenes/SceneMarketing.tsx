import type { ReactNode } from 'react';

import {
  CalendarDays,
  Clapperboard,
  Download,
  ImageIcon,
  LayoutTemplate,
  Plus,
  Send,
  Sparkles,
} from 'lucide-react';
import { useCurrentFrame } from 'remotion';

import {
  Btn,
  Card,
  CARD,
  Chip,
  ease,
  Field,
  FilmScene,
  TourPointer,
  PhotoTile,
  popIn,
  reveal,
  Segmented,
  TierPill,
  typewriter,
} from '@/features/guest/marketing/for-hosts/components/film/FilmPrimitives';
import { FilmShell } from '@/features/guest/marketing/for-hosts/components/film/FilmShell';

import { MARKETING_STUDIO_TAB_LABELS } from '@/features/dashboard/marketing/lib/theme/marketingStudioNav';
import { cn } from '@/lib/utils';

/** Content Studio top bar and its current creative tabs. */
function StudioBar({ mode, children }: { mode: string; children?: ReactNode }) {
  const tabs = Object.values(MARKETING_STUDIO_TAB_LABELS);
  return (
    <div className={cn(CARD, 'mb-4 flex items-center gap-4 px-4 py-3')}>
      <p className="text-foreground text-base font-semibold">Content Studio</p>
      <Segmented
        options={tabs}
        active={mode}
        clicks={mode === 'AI Studio' ? undefined : { Posts: 48, Videos: 96 }}
      />
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </div>
  );
}

export function MarketingStudioScene() {
  const frame = useCurrentFrame();
  const mode = frame < 52 ? 'Calendar' : frame < 100 ? 'Posts' : 'Videos';
  const planOpen = frame >= 154;
  const local = mode === 'Calendar' ? frame : mode === 'Posts' ? frame - 52 : frame - 100;

  return (
    <FilmScene>
      <FilmShell context="property" active="Marketing" dense>
        <StudioBar mode={mode}>
          <Btn icon={CalendarDays} clickAt={150}>
            Plan
          </Btn>
        </StudioBar>
        <div className="grid grid-cols-[220px_1fr] gap-4">
          <div className={cn(CARD, 'space-y-2 p-3')}>
            <p className="text-muted-foreground px-1 text-xs font-semibold uppercase tracking-wide">
              Templates
            </p>
            {[0, 1, 2, 3].map((index) => (
              <PhotoTile key={index} variant={index} className="h-[96px]" />
            ))}
          </div>
          <div className="bg-muted/50 flex h-[540px] items-center justify-center rounded-xl">
            <div key={mode} style={popIn(frame, frame - local, 14)}>
              {mode === 'Calendar' ? (
                <div className="w-[420px] rounded-2xl bg-[#0f3b3a] p-6 text-white shadow-xl">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-teal-200">
                    Monaco 2604
                  </p>
                  <p className="mt-1 text-[28px] font-bold">October openings</p>
                  <div className="mt-4 grid grid-cols-7 gap-1.5">
                    {Array.from({ length: 35 }, (_, index) => {
                      const free = [5, 6, 7, 13, 14, 19, 20, 26, 27, 28].includes(index);
                      return (
                        <span
                          key={index}
                          className={cn(
                            'flex h-8 items-center justify-center rounded-md text-[11px] font-semibold',
                            free ? 'bg-teal-300 text-[#0f3b3a]' : 'bg-white/10 text-white/50'
                          )}
                        >
                          {index + 1 <= 31 ? index + 1 : ''}
                        </span>
                      );
                    })}
                  </div>
                  <p className="mt-4 text-sm text-teal-100">
                    Book direct and save. Message us today.
                  </p>
                </div>
              ) : mode === 'Posts' ? (
                <PhotoTile variant={0} className="h-[440px] w-[352px] shadow-xl">
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                  <div className="absolute inset-x-6 bottom-6 text-white">
                    <p className="text-[34px] font-extrabold leading-tight">Weekend escape</p>
                    <p className="mt-1 text-sm text-white/85">Pool · City view · Fast Wi-Fi</p>
                    <span className="bg-primary mt-3 inline-flex rounded-lg px-3 py-1.5 text-sm font-semibold">
                      From ₱3,200 a night
                    </span>
                  </div>
                </PhotoTile>
              ) : (
                <div className="w-[560px]">
                  <PhotoTile variant={3} className="h-[315px] shadow-xl">
                    <div className="absolute inset-x-6 bottom-6 text-white">
                      <p className="text-[30px] font-extrabold drop-shadow">Your pool is waiting</p>
                    </div>
                  </PhotoTile>
                  <div className="mt-4 flex gap-1.5">
                    {[0, 1, 2, 3].map((clip) => (
                      <PhotoTile key={clip} variant={clip} className="h-14 flex-1 rounded-lg" />
                    ))}
                  </div>
                  <div className="bg-border mt-2 h-1 rounded-full">
                    <div
                      className="bg-primary h-full rounded-full"
                      style={{ width: `${ease(frame, 124, 200) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </FilmShell>
      {planOpen ? (
        <>
          <div
            className="absolute inset-0 bg-slate-950/40"
            style={{ opacity: ease(frame, 154, 166) }}
          />
          <Card
            className="absolute left-[335px] top-[102px] w-[610px] p-7 shadow-2xl"
            style={popIn(frame, 154)}
          >
            <div className="flex items-center justify-between gap-4">
              <p className="text-foreground text-xl font-bold">What to post</p>
              <Segmented options={['Today', '3 days', '5 days', 'Week']} active="Today" />
            </div>
            <div className="border-border mt-5 flex items-center gap-4 rounded-xl border p-4">
              <PhotoTile variant={0} className="size-[82px] shrink-0" />
              <div className="min-w-0 flex-1">
                <Chip tone="primary">Availability post</Chip>
                <p className="text-foreground mt-2 text-base font-semibold">
                  Fill the October 24–26 gap
                </p>
                <p className="text-muted-foreground mt-1 text-sm">Two open nights this weekend.</p>
              </div>
              <Btn variant="primary">Make this</Btn>
            </div>
          </Card>
        </>
      ) : null}
    </FilmScene>
  );
}

/* ---------------- AI Studio: photos and posts ---------------- */

const PROMPT = 'Bright living room at golden hour, city view';

function GenerateComposer({
  kind,
  frame,
  children,
  tier,
  clickAt,
}: {
  kind: 'Photo' | 'Clip';
  frame: number;
  children: ReactNode;
  tier: string;
  clickAt: number;
}) {
  return (
    <div className={cn(CARD, 'flex h-[512px] w-[380px] shrink-0 flex-col p-5')}>
      <div className="mb-4 flex items-center gap-2">
        <div className="bg-muted inline-flex rounded-lg p-1">
          {[
            { label: 'Post', icon: LayoutTemplate },
            { label: 'Photo', icon: ImageIcon },
            { label: 'Clip', icon: Clapperboard },
          ].map(({ label, icon: Icon }) => (
            <span
              key={label}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold',
                label === kind ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </span>
          ))}
        </div>
        <TierPill tier={tier} />
      </div>
      <div className="min-h-0 flex-1 space-y-4">{children}</div>
      <span
        className="bg-primary-strong text-primary-foreground relative flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-semibold shadow-sm"
        style={{ opacity: 0.7 + ease(frame, 60, 80) * 0.3 }}
      >
        <Sparkles className="size-4" />
        Generate
        <TourPointer at={clickAt} />
      </span>
    </div>
  );
}

function Generating({ frame, from }: { frame: number; from: number }) {
  const sweep = ((frame - from) % 40) / 40;
  return (
    <div className="bg-muted relative h-full w-full overflow-hidden rounded-xl">
      <div
        className="via-background/70 absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent to-transparent"
        style={{ left: `${-50 + sweep * 150}%` }}
      />
    </div>
  );
}

export function AiPhotoScene() {
  const frame = useCurrentFrame();
  const generating = frame >= 84 && frame < 124;
  const done = frame >= 124;

  return (
    <FilmScene>
      <FilmShell context="property" active="Marketing" dense>
        <StudioBar mode="AI Studio" />
        <div className="flex gap-4">
          <GenerateComposer kind="Photo" frame={frame} tier="Pro" clickAt={80}>
            <Field
              multiline
              label="Describe the photo"
              value={typewriter(PROMPT, frame, 8, 50)}
              caret={frame < 54}
            />
            <div>
              <p className="text-foreground mb-1.5 text-[13px] font-medium">Your photos</p>
              <div className="flex gap-2">
                {[0, 1, 2].map((index) => (
                  <PhotoTile
                    key={index}
                    variant={index}
                    className="size-16 rounded-lg"
                    style={reveal(frame, 30 + index * 5)}
                  />
                ))}
                <span className="border-border text-muted-foreground flex size-16 items-center justify-center rounded-lg border border-dashed">
                  <Plus className="size-5" />
                </span>
              </div>
            </div>
            <div>
              <p className="text-foreground mb-1.5 text-[13px] font-medium">Look</p>
              <div className="flex flex-wrap gap-1.5">
                {['Golden hour', 'Bright and airy', 'Evening glow'].map((look, index) => (
                  <span
                    key={look}
                    className={cn(
                      'relative rounded-full border px-3 py-1 text-[13px] font-medium',
                      index === 0 && frame >= 58
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-foreground'
                    )}
                  >
                    {look}
                    {index === 0 ? <TourPointer at={55} /> : null}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-foreground mb-1.5 text-[13px] font-medium">Quality</p>
              <Segmented options={['Draft', 'Standard']} active="Standard" />
            </div>
          </GenerateComposer>

          <div className={cn(CARD, 'flex h-[512px] flex-1 flex-col gap-3 p-4')}>
            <p className="text-foreground text-base font-semibold">Photo preview</p>
            <div className="relative min-h-0 flex-1 rounded-xl">
              {done ? (
                <PhotoTile
                  variant={0}
                  className="[&>img]:saturate-125 h-full [&>img]:brightness-110"
                  style={popIn(frame, 124)}
                />
              ) : generating ? (
                <Generating frame={frame} from={84} />
              ) : (
                <PhotoTile variant={0} className="h-full" />
              )}
            </div>
            <p className="text-muted-foreground text-sm">
              {done ? 'Example result' : 'Reference photo'}
            </p>
          </div>
        </div>
      </FilmShell>
    </FilmScene>
  );
}

/* ---------------- AI Studio: video ---------------- */

const CAMERA_MOVES = ['Push in', 'Pull back', 'Pan', 'Orbit', 'Rise', 'Walkthrough'];

export function AiVideoScene() {
  const frame = useCurrentFrame();
  const generating = frame >= 74 && frame < 110;
  const done = frame >= 110;
  // Preview the first few seconds of the example push-in at the playback rate.
  const seconds = Math.max(0, (frame - 110) / 30);
  const play = Math.min(1, seconds / 8);

  return (
    <FilmScene>
      <FilmShell context="property" active="Marketing" dense>
        <StudioBar mode="AI Studio" />
        <div className="flex gap-4">
          <GenerateComposer kind="Clip" frame={frame} tier="Business" clickAt={70}>
            <div>
              <p className="text-foreground mb-1.5 text-[13px] font-medium">Start from a photo</p>
              <PhotoTile variant={3} className="h-[110px]" />
            </div>
            <div>
              <p className="text-foreground mb-1.5 text-[13px] font-medium">Camera move</p>
              <div className="grid grid-cols-3 gap-1.5">
                {CAMERA_MOVES.map((move, index) => (
                  <span
                    key={move}
                    className={cn(
                      'relative rounded-lg border px-2 py-2 text-center text-[13px] font-medium',
                      index === 0 && frame >= 40
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-foreground'
                    )}
                  >
                    {move}
                    {index === 0 ? <TourPointer at={38} /> : null}
                  </span>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-foreground mb-1.5 text-[13px] font-medium">Sound</p>
                <Segmented options={['Ambient', 'Music']} active="Ambient" />
              </div>
              <div>
                <p className="text-foreground mb-1.5 text-[13px] font-medium">Resolution</p>
                <Segmented options={['720p', '1080p']} active="1080p" />
              </div>
            </div>
          </GenerateComposer>

          <div className={cn(CARD, 'flex h-[512px] flex-1 flex-col p-4')}>
            <div className="relative flex-1 overflow-hidden rounded-xl">
              {done ? (
                <div className="absolute inset-0" style={popIn(frame, 110)}>
                  <PhotoTile
                    variant={3}
                    className="absolute inset-0 rounded-none"
                    style={{ transform: `scale(${1 + play * 0.18})`, transformOrigin: '50% 60%' }}
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4">
                    <div className="h-1 overflow-hidden rounded-full bg-white/30">
                      <div
                        className="h-full rounded-full bg-white"
                        style={{ width: `${play * 100}%` }}
                      />
                    </div>
                    <div className="mt-2 flex justify-between text-xs font-semibold text-white">
                      <span>0:0{Math.min(8, Math.floor(seconds))}</span>
                      <span>0:08</span>
                    </div>
                  </div>
                </div>
              ) : generating ? (
                <Generating frame={frame} from={74} />
              ) : (
                <div className="border-border flex h-full items-center justify-center rounded-xl border border-dashed">
                  <Clapperboard className="text-muted-foreground size-7" />
                </div>
              )}
            </div>
            <div
              className="mt-3 flex items-center gap-2"
              style={done ? reveal(frame, 120) : { opacity: 0 }}
            >
              <Chip tone="primary">8s · 1080p</Chip>
              <Chip>Push in</Chip>
              <span className="text-muted-foreground text-xs">Example preview</span>
              <div className="ml-auto flex gap-2">
                <Btn icon={Download} className="h-9">
                  Download
                </Btn>
                <Btn variant="primary" icon={Send} className="h-9">
                  Publish
                </Btn>
              </div>
            </div>
          </div>
        </div>
      </FilmShell>
    </FilmScene>
  );
}
