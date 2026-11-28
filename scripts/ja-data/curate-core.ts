import type { Rng } from '../../src/shared/prng.ts';
import {
  isUsableName,
  isUsableTown,
  parseGimeiNames,
  parseKenAll,
  type GimeiName,
  type KenAllRow,
} from './sources.ts';

/** Given names per sex; gimei has ~4× more female than male names, so both are capped. */
export const GIVEN_NAMES_PER_SEX = 800;
/** Towns per prefecture: 47 × 40 ≈ 1,900 rows. */
export const TOWNS_PER_PREFECTURE = 40;

export interface Subsets {
  /** gimei-format YAML holding only the chosen rows, verbatim. */
  namesYml: string;
  /** `utf_ken_all.csv` rows, verbatim, in upstream order. */
  kenAllCsv: string;
  counts: { names: number; towns: number };
}

/**
 * Choose the vendored subsets: every usable family name, a sample of usable
 * given names per sex, and a sample of usable towns per prefecture (so every
 * prefecture can be drawn). Rows keep their upstream order and text.
 */
export function curate(namesYml: string, kenAllCsv: string, rng: Rng): Subsets {
  const names = parseGimeiNames(namesYml);
  const male = sample(names.male.filter(isUsableName), GIVEN_NAMES_PER_SEX, rng);
  const female = sample(names.female.filter(isUsableName), GIVEN_NAMES_PER_SEX, rng);
  const family = names.family.filter(isUsableName);

  const byPrefecture = new Map<string, KenAllRow[]>();
  for (const row of parseKenAll(kenAllCsv).filter(isUsableTown)) {
    const code = row.jis.slice(0, 2);
    byPrefecture.set(code, [...(byPrefecture.get(code) ?? []), row]);
  }
  const towns = [...byPrefecture.keys()]
    .sort()
    .flatMap((code) => sample(byPrefecture.get(code) ?? [], TOWNS_PER_PREFECTURE, rng));

  return {
    namesYml: [
      '# Subset of gimei lib/data/names.yml (MIT, (c) 2012 willnet). See data/ja/LICENSES.md.',
      'first_name:',
      '  male:',
      ...lines(male),
      '  female:',
      ...lines(female),
      'last_name:',
      ...lines(family),
      '',
    ].join('\n'),
    kenAllCsv: `${towns.map((row) => row.line).join('\r\n')}\r\n`,
    counts: { names: male.length + female.length + family.length, towns: towns.length },
  };
}

function lines(names: readonly GimeiName[]): string[] {
  return names.map((name) => name.line);
}

/** `count` items drawn without replacement, in their original order. */
export function sample<T>(items: readonly T[], count: number, rng: Rng): T[] {
  if (items.length <= count) return [...items];
  const indices = items.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [indices[i], indices[j]] = [indices[j] ?? 0, indices[i] ?? 0];
  }
  return indices
    .slice(0, count)
    .sort((a, b) => a - b)
    .flatMap((i) => {
      const item = items[i];
      return item === undefined ? [] : [item];
    });
}
