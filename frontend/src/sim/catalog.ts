// The video catalog: films from the Blender open movies, cut into short clips.
// Mirrors backend/app/sim/catalog.py.

import type { Video as VideoJson } from '../types';

export const CLIPS_PER_FILM = 5;

export interface Film {
  id: string;
  name: string;
  color: string; // placeholder frame color, shown until the clip loads
}

export const FILMS: readonly Film[] = [
  { id: 'bbb', name: 'Big Buck Bunny', color: '#3F6B3B' },
  { id: 'sintel', name: 'Sintel', color: '#7A4E22' },
  { id: 'tos', name: 'Tears of Steel', color: '#2F5677' },
  { id: 'ed', name: 'Elephants Dream', color: '#5A447A' },
];

/** Film used by the "Release new video" button. */
export const SPRING: Film = { id: 'spring', name: 'Spring', color: '#8A3A5C' };

export class CatalogVideo {
  readonly id: string;
  readonly film: Film;
  readonly clip: number;
  /** Sim minute it was released; null = in the catalog from the start. */
  readonly release: number | null;
  /** Global popularity before city taste. */
  base = 0;

  constructor(id: string, film: Film, clip: number, release: number | null = null) {
    this.id = id;
    this.film = film;
    this.clip = clip;
    this.release = release;
  }

  get name(): string {
    return `${this.film.name} ${this.clip}`;
  }

  /** Releases past clip 5 reuse the same five files. */
  get file(): string {
    return `${this.film.id}-${((this.clip - 1) % CLIPS_PER_FILM) + 1}.mp4`;
  }

  toJSON(): VideoJson {
    return {
      id: this.id,
      name: this.name,
      film: this.film.id,
      filmName: this.film.name,
      clip: this.clip,
      color: this.film.color,
      file: this.file,
    };
  }
}

export function startingCatalog(): CatalogVideo[] {
  return FILMS.flatMap((f) =>
    Array.from({ length: CLIPS_PER_FILM }, (_, i) => new CatalogVideo(`${f.id}-${i + 1}`, f, i + 1)),
  );
}
