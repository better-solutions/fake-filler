import * as v from 'valibot';
import type { RuleIssue } from './rules';

/**
 * Site scope of field rules and record overrides: an optional `sites` list of
 * host patterns, matched against the top-level tab origin. `*.` covers the
 * domain and its subdomains; scheme and port are optional; paths are not
 * supported. An empty list means global. Site-scoped items are evaluated
 * before global ones, each tier in list order.
 */

interface SitePattern {
  scheme: 'http' | 'https' | undefined;
  host: string;
  /** `*.host`: the host and every subdomain. */
  wildcard: boolean;
  port: string | undefined;
}

const SCHEME = /^([a-z][a-z0-9+.-]*):\/\//;
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/;
const PORT = /^\d{1,5}$/;
const DEFAULT_PORTS: Readonly<Record<string, string>> = { http: '80', https: '443' };

type Parsed = { ok: true; pattern: SitePattern } | { ok: false; message: string };

function parsePattern(raw: string): Parsed {
  let rest = raw.trim().toLowerCase();
  let scheme: SitePattern['scheme'];
  const schemeMatch = SCHEME.exec(rest);
  if (schemeMatch !== null) {
    const name = schemeMatch[1];
    if (name !== 'http' && name !== 'https') {
      return { ok: false, message: 'Scheme must be http or https' };
    }
    scheme = name;
    rest = rest.slice(schemeMatch[0].length);
  }
  if (rest.includes('/')) return { ok: false, message: 'Paths are not supported' };
  let port: string | undefined;
  const colon = rest.lastIndexOf(':');
  if (colon !== -1) {
    port = rest.slice(colon + 1);
    rest = rest.slice(0, colon);
    if (!PORT.test(port)) return { ok: false, message: 'Invalid port' };
  }
  const wildcard = rest.startsWith('*.');
  const host = wildcard ? rest.slice(2) : rest;
  if (host.includes('*') || rest === '*') {
    return { ok: false, message: 'Only a leading *. is allowed' };
  }
  if (!HOST.test(host)) return { ok: false, message: 'Not a host' };
  return { ok: true, pattern: { scheme, host, wildcard, port } };
}

/** A rule's or override's `sites`: every entry a usable host pattern. */
export const SitesSchema = v.optional(
  v.array(
    v.pipe(
      v.string(),
      v.check((site) => parsePattern(site).ok, 'Not a host pattern (no paths; only a leading *.)'),
    ),
  ),
);

/** Save-time check of a `sites` list: one issue per unusable pattern. */
export function validateSites(sites: readonly string[]): RuleIssue[] {
  return sites.flatMap((site) => {
    const parsed = parsePattern(site);
    return parsed.ok ? [] : [{ path: 'sites', message: `${site}: ${parsed.message}` }];
  });
}

/** The editor's textarea: one trimmed pattern per non-empty line. */
export function sitesOfText(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** Whether a host pattern covers the origin (scheme + host + port). An unusable pattern covers nothing. */
export function matchesSite(pattern: string, origin: string): boolean {
  const parsed = parsePattern(pattern);
  if (!parsed.ok || !URL.canParse(origin)) return false;
  const { scheme, host, wildcard, port } = parsed.pattern;
  const url = new URL(origin);
  const urlScheme = url.protocol.slice(0, -1);
  if (scheme !== undefined && scheme !== urlScheme) return false;
  if (port !== undefined && port !== (url.port || DEFAULT_PORTS[urlScheme])) return false;
  const hostname = url.hostname.toLowerCase();
  return hostname === host || (wildcard && hostname.endsWith(`.${host}`));
}

interface Scoped {
  sites?: readonly string[] | undefined;
}

/** Whether the item has a site scope; without one it is global. */
export function isSiteScoped(item: Scoped): boolean {
  return (item.sites ?? []).length > 0;
}

/** Whether the item runs on the page at `origin`: global items always do. */
export function appliesTo(item: Scoped, origin: string | undefined): boolean {
  if (!isSiteScoped(item)) return true;
  return origin !== undefined && (item.sites ?? []).some((site) => matchesSite(site, origin));
}

/** The site-scoped items whose sites cover the origin, in list order. */
export function siteItemsFor<T extends Scoped>(
  list: readonly T[],
  origin: string | undefined,
): T[] {
  return list.filter((item) => isSiteScoped(item) && appliesTo(item, origin));
}

/** Evaluation order on the page at `origin`: its site items, then the global ones. */
export function orderForOrigin<T extends Scoped>(
  list: readonly T[],
  origin: string | undefined,
): T[] {
  return [...siteItemsFor(list, origin), ...list.filter((item) => !isSiteScoped(item))];
}

/**
 * Move the item `id` before `beforeId` (or to the end of its tier when
 * unset), within its own tier only; the list comes back site tier first.
 * Unchanged when `beforeId` is in the other tier or `id` is unknown.
 */
export function moveInTier<T extends Scoped & { id: string }>(
  list: readonly T[],
  id: string,
  beforeId: string | undefined,
): T[] {
  const moving = list.find((item) => item.id === id);
  if (moving === undefined || id === beforeId) return [...list];
  const tier = isSiteScoped(moving);
  const target = beforeId === undefined ? undefined : list.find((item) => item.id === beforeId);
  if (beforeId !== undefined && (target === undefined || isSiteScoped(target) !== tier)) {
    return [...list];
  }
  const site = list.filter((item) => isSiteScoped(item) && item.id !== id);
  const rest = list.filter((item) => !isSiteScoped(item) && item.id !== id);
  const own = tier ? site : rest;
  const at = beforeId === undefined ? own.length : own.findIndex((item) => item.id === beforeId);
  own.splice(at, 0, moving);
  return [...site, ...rest];
}

/** An origin from what the user typed in "+ origin…": a bare host means https. */
export function originOfInput(input: string): string | undefined {
  const text = input.trim();
  if (text === '') return undefined;
  const withScheme = SCHEME.test(text.toLowerCase()) ? text : `https://${text}`;
  if (!URL.canParse(withScheme)) return undefined;
  const url = new URL(withScheme);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  if (!HOST.test(url.hostname)) return undefined;
  return url.origin;
}

/** Origins of granted host match patterns (`https://example.com/*`); wildcard grants name none. */
export function originsOfGrants(patterns: readonly string[]): string[] {
  return patterns.flatMap((pattern) => {
    const match = /^(https?):\/\/([^/*]+)\/\*$/.exec(pattern);
    return match === null ? [] : [`${match[1] ?? ''}://${match[2] ?? ''}`];
  });
}

/**
 * Origins the user granted at runtime, sorted: what the Granted origins page
 * lists. Patterns the manifest requires cannot be revoked, so they are left out.
 */
export function revocableOrigins(
  granted: readonly string[],
  required: readonly string[],
): string[] {
  const fixed = new Set(required);
  return originsOfGrants(granted.filter((pattern) => !fixed.has(pattern))).sort();
}

/** The host (with port) of an origin, as the UI shows it and a new site rule is scoped to. */
export function hostOf(origin: string): string {
  return new URL(origin).host;
}
