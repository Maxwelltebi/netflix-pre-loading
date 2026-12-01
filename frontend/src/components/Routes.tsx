import { STAGE } from '../layout';

export type RouteKind = 'hit' | 'nb' | 'org' | 'copy';

export interface Route {
  key: string;
  d: string;
  kind: RouteKind;
  seconds: number;
}

/** The glowing lines, drawn under the cards. */
export function RouteLines({ routes }: { routes: Route[] }) {
  return (
    <svg
      className="routes"
      width={STAGE.width}
      height={STAGE.height}
      viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
      aria-hidden="true"
    >
      {routes.map((r) => (
        <path key={r.key} d={r.d} className={`r r-${r.kind}`} />
      ))}
    </svg>
  );
}

/** The video dots travelling along each line, drawn over the cards. */
export function RouteDots({ routes }: { routes: Route[] }) {
  return (
    <>
      {routes.map((r) => (
        <div
          key={r.key}
          className={`dot d-${r.kind}`}
          aria-hidden="true"
          style={{ offsetPath: `path('${r.d}')`, animationDuration: `${r.seconds}s` }}
        />
      ))}
    </>
  );
}
