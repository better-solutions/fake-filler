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

/** What a fill wants in one field. */
export interface Wanted {
  /** The value the record wants in this field. */
  want: string;
  /** Option labels that mean the same as `want` (JIS code, romaji, M/F…). */
  synonyms?: readonly string[];
  /** Options never picked at random (その他 for gender). */
  avoid?: readonly string[];
  /**
   * A rule's literal value: only an option whose value, else whose text,
   * equals `want` after NFKC is chosen; never a random one.
   */
  exact?: boolean;
}

/**
 * What the engine asks of the page's MAIN world, through the SW. Only
 * flatpickr needs it: its state lives on the instance, out of reach of the
 * isolated world. `'set'` on success, else why not.
 */
export interface MainWorld {
  flatpickrSetDate(input: HTMLElement, iso: string): Promise<string>;
}

/** Everything a driver needs besides the field itself. */
export interface DriveContext extends Wanted {
  pick: Pick;
  /** Absent where no MAIN-world access is wired (a widget needing it then fails). */
  mainWorld?: MainWorld;
}

/**
 * Pick the item whose labels match what is wanted, ignoring case, width and
 * spacing. Tiers, first hit wins: `want`, then a synonym, each as the
 * item's first label (its text) before any label (its value); the same number
 * (`4` ↔ `04` ↔ `4月`); `want` inside a label, not inside a longer word or
 * number. Else a random item (none that is avoided, when there is a choice),
 * flagged as not matching.
 */
export function chooseByLabel<T>(
  items: readonly T[],
  labelsOf: (item: T) => readonly string[],
  { want, synonyms = [], avoid = [], pick, exact = false }: DriveContext,
): { item: T; matched: boolean } | undefined {
  const labels = new Map(items.map((item) => [item, labelsOf(item).map(normalizeOption)]));
  const find = (test: (labels: readonly string[]) => boolean): T | undefined =>
    items.find((item) => test(labels.get(item) ?? []));
  const target = normalizeOption(want);
  if (exact) {
    // The value is the item's last label; its text the first.
    const hit =
      find((ls) => ls.length > 1 && ls.at(-1) === target) ?? find((ls) => ls[0] === target);
    return hit === undefined ? undefined : { item: hit, matched: true };
  }
  const others = synonyms.map(normalizeOption).filter(Boolean);
  const number = /^\d+$/.test(target) ? Number(target) : undefined;
  const tiers: ((labels: readonly string[]) => boolean)[] =
    target === ''
      ? []
      : [
          (ls) => ls[0] === target,
          (ls) => ls.includes(target),
          (ls) => others.includes(ls[0] ?? ''),
          (ls) => ls.some((l) => others.includes(l)),
          (ls) => number !== undefined && ls.some((l) => numbersIn(l).includes(number)),
          (ls) => ls.some((l) => containsWord(l, target)),
        ];
  for (const tier of tiers) {
    const hit = find(tier);
    if (hit !== undefined) return { item: hit, matched: true };
  }
  if (items.length === 0) return undefined;
  const avoided = avoid.map(normalizeOption);
  const allowed = items.filter(
    (item) => !(labels.get(item) ?? []).some((l) => avoided.some((a) => containsWord(l, a))),
  );
  const pool = allowed.length > 0 ? allowed : items;
  const item = pool[clampIndex(pick(pool.length), pool.length)];
  return item === undefined ? undefined : { item, matched: false };
}

function normalizeOption(text: string): string {
  return normalize(text.normalize('NFKC'));
}

function numbersIn(label: string): number[] {
  return Array.from(label.matchAll(/\d+/g), (m) => Number(m[0]));
}

/** `target` inside `label`, not as part of a longer ASCII word or number ("male" ⊄ "female"). */
function containsWord(label: string, target: string): boolean {
  const alnum = /[a-z0-9]/;
  for (let at = label.indexOf(target); at !== -1; at = label.indexOf(target, at + 1)) {
    const before = label.charAt(at - 1);
    const after = label.charAt(at + target.length);
    const edgeOk = (edge: string, inner: string): boolean =>
      !(alnum.test(edge) && alnum.test(inner));
    if (edgeOk(before, target.charAt(0)) && edgeOk(after, target.charAt(target.length - 1))) {
      return true;
    }
  }
  return false;
}

function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(0, Math.floor(index)), count - 1);
}

export const NO_MATCH_REASON = 'no option matched the wanted value; picked one at random';

/** A driver's result once it knows whether its pick matched what was wanted. */
export function picked(value: string, matched: boolean): DriverResult {
  return matched
    ? { outcome: 'filled', value }
    : { outcome: 'adjusted', value, reason: NO_MATCH_REASON };
}
