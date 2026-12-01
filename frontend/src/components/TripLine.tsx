import type { RouteKind } from './Routes';

interface Props {
  kind: RouteKind;
  seconds: number;
  from?: string;
  to?: string;
}

/**
 * A straight track with a dot moving along it: the compact layout's version of a route line.
 * Uses the same colors and dashes as the routes on the desktop stage.
 */
export function TripLine({ kind, seconds, from, to }: Props) {
  const label = from && to ? `Video travelling from ${from} to ${to}` : undefined;
  return (
    <div className={`trip trip--${kind}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {from && <span className="trip__end">{from}</span>}
      <span className="trip__track">
        <span className="trip__dot" style={{ animationDuration: `${seconds}s` }} />
      </span>
      {to && <span className="trip__end">{to}</span>}
    </div>
  );
}
