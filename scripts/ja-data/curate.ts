/**
 * Manual refresh step: cut the vendored subsets in `data/ja/` from the full
 * upstream files. Not part of the build, because Japan Post's download is
 * blocked from some networks; the subsets are committed instead.
 *
 *   pnpm data:ja:curate <names.yml> <utf_ken_all.csv> "<names source>" "<addresses source>"
 *
 * names.yml:        https://github.com/willnet/gimei/blob/main/lib/data/names.yml
 * utf_ken_all.csv:  https://www.post.japanpost.jp/zipcode/dl/utf-zip.html
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRng, type Rng } from '../../src/shared/prng.ts';
import { curate, type Subsets } from './curate-core.ts';

const [namesPath, kenAllPath, namesSource, addressesSource] = process.argv.slice(2);
if (!namesPath || !kenAllPath || !namesSource || !addressesSource) {
  console.error('usage: curate <names.yml> <utf_ken_all.csv> <names source> <addresses source>');
  process.exit(1);
}

/** Fixed, so re-running on the same upstream files yields the same subsets. */
const CURATION_SEED = 20261128;
const rng: Rng = createRng(CURATION_SEED);
const subsets: Subsets = curate(
  readFileSync(namesPath, 'utf8'),
  readFileSync(kenAllPath, 'utf8'),
  rng,
);

const dir = new URL('../../data/ja/', import.meta.url);
writeFileSync(new URL('gimei-names.subset.yml', dir), subsets.namesYml);
writeFileSync(new URL('utf_ken_all.subset.csv', dir), subsets.kenAllCsv);
writeFileSync(
  new URL('sources.json', dir),
  `${JSON.stringify({ names: namesSource, addresses: addressesSource }, null, 2)}\n`,
);
console.log(`names: ${String(subsets.counts.names)}, towns: ${String(subsets.counts.towns)}`);
