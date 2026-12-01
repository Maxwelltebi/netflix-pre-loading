// Turns backend state into what each screen and server card shows.

import type { RouteKind } from './components/Routes';
import { outcomeMeta, routeKind, routeSeconds } from './theme';
import type { City, ServerState, SlotState, Video, ViewerState } from './types';

export type ScreenMode = 'playing' | 'asleep' | 'idle';

export interface ScreenView {
  city: string;
  mode: ScreenMode;
  buffering: boolean;
  video: Video | null;
  pct: number;
  badge: string;
  badgeClass: string;
  frameBorder: string;
  srcText: string;
  startText: string;
  bufferText: string;
  /** The video's trip, for the compact layout's trip line. */
  trip: { kind: RouteKind; seconds: number; from: string } | null;
}

export function screenView(
  vw: ViewerState,
  t: number,
  cityMap: Record<string, City>,
  videos: Record<string, Video>,
): ScreenView {
  const c = cityMap[vw.city];
  const s = vw.session;
  const base: ScreenView = {
    city: c?.name ?? vw.city,
    mode: 'idle',
    buffering: false,
    video: null,
    pct: 0,
    badge: 'Idle',
    badgeClass: 'badge--idle',
    frameBorder: '#FFFFFF',
    srcText: 'Choosing the next video.',
    startText: '',
    bufferText: '',
    trip: null,
  };
  if (!s) {
    if (vw.asleep) {
      return { ...base, mode: 'asleep', badge: 'Asleep', badgeClass: 'badge--asleep', srcText: 'Asleep until morning. Few people watch at night.' };
    }
    return base;
  }
  const meta = outcomeMeta[s.outcome];
  const srcName =
    s.src === 'origin'
      ? 'main storage (far away)'
      : s.src === 'near'
        ? `the ${base.city} server (nearby)`
        : `the ${cityMap[s.servedBy]?.name ?? s.servedBy} server (next region)`;
  return {
    ...base,
    mode: 'playing',
    buffering: vw.buffering,
    video: videos[s.video] ?? null,
    pct: Math.max(0, Math.min(100, Math.round(((t - s.start) / (s.end - s.start)) * 100))),
    badge: meta.label,
    badgeClass: meta.badge,
    frameBorder: meta.line,
    srcText: `Sent from ${srcName}`,
    startText: `Start ${s.startSec.toFixed(1)} s (modeled)`,
    bufferText: `Starting video from ${srcName}`,
    trip: {
      kind: routeKind[s.src],
      seconds: routeSeconds[routeKind[s.src]],
      from: s.src === 'origin' ? 'Main storage' : `${cityMap[s.servedBy]?.name ?? s.servedBy} server`,
    },
  };
}

export interface SlotView {
  name: string;
  color: string;
  variant: 'empty' | 'copying' | 'queued' | 'ready';
  tag: string;
  isFreeSlot: boolean;
  pct: number;
}

export function slotView(slot: SlotState | null, videos: Record<string, Video>, isFreeSlot: boolean): SlotView {
  if (!slot) return { name: 'Empty', color: '#DCE2EA', variant: 'empty', tag: 'Free slot', isFreeSlot, pct: 0 };
  const v = videos[slot.video];
  const name = v?.name ?? slot.video;
  const swatch = v?.color ?? '#94A3B8';
  const pct = Math.round(slot.progress * 100);
  if (slot.state === 'copying') return { name, color: swatch, variant: 'copying', tag: `Copying ${pct}%`, isFreeSlot, pct };
  if (slot.state === 'queued') return { name, color: swatch, variant: 'queued', tag: 'Waiting to copy', isFreeSlot, pct: 0 };
  return { name, color: swatch, variant: 'ready', tag: isFreeSlot ? 'Free slot' : 'Planned', isFreeSlot, pct: 0 };
}

export function serverStatus(s: ServerState): { text: string; badgeClass: string; flash: boolean } {
  if (s.pending) return { text: 'Copying', badgeClass: 'badge--asleep', flash: false };
  const full = s.active >= s.capacity;
  if (full || s.recentHealthMiss) return { text: full ? 'Full' : 'Was full', badgeClass: 'badge--health', flash: true };
  return { text: 'Ready', badgeClass: 'badge--hit', flash: false };
}
