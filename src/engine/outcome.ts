import type { FieldOutcome } from '../shared/report';
import { normalize } from './dom';

/** What one driver did to one field. */
export interface DriverResult {
  outcome: Exclude<FieldOutcome, 'skipped'>;
  /** The value the field now holds (or was meant to hold, on failure). */
  value: string;
  reason?: string;
}

/** Chooses an index in `[0, count)`; injected so tests are deterministic. */
export type Pick = (count: number) => number;

export const randomPick: Pick = (count) => Math.floor(Math.random() * count);

/** Everything a driver needs besides the field itself. */
export interface DriveContext {
  /** The value the record wants in this field. */
  want: string;
  pick: Pick;
}

/**
 * Pick the item whose label matches `want` (exact, then substring, ignoring
 * case and spacing); else a random one, flagged as not matching.
 */
export function chooseByLabel<T>(
  items: readonly T[],
  labelsOf: (item: T) => readonly string[],
  want: string,
  pick: Pick,
): { item: T; matched: boolean } | undefined {
  const target = normalize(want);
  if (target !== '') {
    const exact = items.find((item) => labelsOf(item).some((l) => normalize(l) === target));
    if (exact !== undefined) return { item: exact, matched: true };
    const partial = items.find((item) => labelsOf(item).some((l) => normalize(l).includes(target)));
    if (partial !== undefined) return { item: partial, matched: true };
  }
  if (items.length === 0) return undefined;
  const item = items[clampIndex(pick(items.length), items.length)];
  return item === undefined ? undefined : { item, matched: false };
}

function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(0, Math.floor(index)), count - 1);
}

export const NO_MATCH_REASON = 'no option matched the wanted value; picked one at random';
