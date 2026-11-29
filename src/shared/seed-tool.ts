import * as v from 'valibot';
import { isRestrictedUrl } from './actions';
import { parseWith } from './parse';
import { SeedSchema } from './record';
import { originOf } from './settings';

const SeedInputSchema = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^\d+$/),
  v.transform(Number),
  SeedSchema,
);

/** A record seed pasted from a fill report; `undefined` when it is not one. */
export function parseSeedInput(input: string): number | undefined {
  return parseWith(SeedInputSchema, input);
}

/** The parts of a `tabs.Tab` the picker reads. */
export interface TabLike {
  id?: number | undefined;
  url?: string | undefined;
  title?: string | undefined;
}

export interface SeedTabChoice {
  tabId: number;
  label: string;
  /** `undefined` when the options page may not see the tab's URL, or no extension may fill it. */
  origin: string | undefined;
  /** A page no extension may fill (browser pages, the Web Store, PDFs): granting can't help. */
  restricted: boolean;
  selectable: boolean;
}

/**
 * The Tools page's target tabs. The options page has no activeTab grant, so
 * only tabs on an origin the extension holds host access to can be filled.
 */
export function seedTabChoices(
  tabs: readonly TabLike[],
  isGranted: (origin: string) => boolean,
): SeedTabChoice[] {
  return tabs.flatMap(({ id, url, title }) => {
    if (id === undefined) return [];
    // Without host access the options page sees no URL: such tabs only need a grant.
    const restricted = url !== undefined && isRestrictedUrl(url);
    const origin = url === undefined || restricted ? undefined : originOf(url);
    const label = title !== undefined && title !== '' ? title : (url ?? `Tab ${String(id)}`);
    return [
      {
        tabId: id,
        label,
        origin,
        restricted,
        selectable: origin !== undefined && isGranted(origin),
      },
    ];
  });
}
