import type { EventKind, Outcome, Source } from './types';

export const color = {
  hit: '#22B8CF',
  neighbor: '#F59E0B',
  origin: '#F43F5E',
  copy: '#8B5CF6',
  idleDot: '#DCE2EA',
} as const;

export const outcomeMeta: Record<Outcome, { label: string; badge: string; line: string }> = {
  hit: { label: 'Hit', badge: 'badge--hit', line: color.hit },
  content: { label: 'Content miss', badge: 'badge--content', line: color.neighbor },
  health: { label: 'Health miss', badge: 'badge--health', line: color.origin },
};

export const routeKind: Record<Source, 'hit' | 'nb' | 'org'> = { near: 'hit', neighbor: 'nb', origin: 'org' };
export const routeSeconds = { hit: 1.0, nb: 1.6, org: 2.6, copy: 1.8 } as const;

export const eventColor: Record<EventKind, string> = {
  hit: '#0E6A78',
  content: '#8A5300',
  health: '#A3142E',
  copy: '#5B21B6',
  delete: '#8C3B4A',
  plan: '#334155',
  release: '#9D174D',
};
