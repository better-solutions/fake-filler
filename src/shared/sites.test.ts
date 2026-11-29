import { describe, expect, it } from 'vitest';
import {
  appliesTo,
  isSiteScoped,
  matchesSite,
  moveInTier,
  orderForOrigin,
  originOfInput,
  originsOfGrants,
  revocableOrigins,
  siteItemsFor,
  sitesOfText,
  validateSites,
} from './sites';

describe('matchesSite', () => {
  it.each([
    ['example.com', 'https://example.com', true],
    ['example.com', 'http://example.com:8080', true],
    ['example.com', 'https://www.example.com', false],
    ['*.example.com', 'https://example.com', true],
    ['*.example.com', 'https://a.b.example.com', true],
    ['*.example.com', 'https://badexample.com', false],
    ['https://example.com', 'http://example.com', false],
    ['https://example.com', 'https://example.com', true],
    ['example.com:8080', 'https://example.com:8080', true],
    ['example.com:8080', 'https://example.com', false],
    ['https://example.com:443', 'https://example.com', true],
    ['localhost:5173', 'http://localhost:5173', true],
    ['EXAMPLE.com', 'https://example.com', true],
    ['example.com/path', 'https://example.com', false],
  ])('%s vs %s → %s', (pattern, origin, expected) => {
    expect(matchesSite(pattern, origin)).toBe(expected);
  });
});

describe('validateSites', () => {
  it('accepts hosts, wildcards, schemes and ports', () => {
    expect(
      validateSites(['example.com', '*.qa.example.jp', 'http://localhost:3000', '127.0.0.1']),
    ).toEqual([]);
  });

  it.each([
    ['example.com/login', 'Paths are not supported'],
    ['https://example.com/', 'Paths are not supported'],
    ['ex*ample.com', 'Only a leading *. is allowed'],
    ['*', 'Only a leading *. is allowed'],
    ['example.com:http', 'Invalid port'],
    ['ftp://example.com', 'Scheme must be http or https'],
    ['exa mple.com', 'Not a host'],
  ])('rejects %s', (pattern, message) => {
    expect(validateSites([pattern])).toEqual([
      { path: 'sites', message: `${pattern}: ${message}` },
    ]);
  });
});

describe('sitesOfText', () => {
  it('keeps one trimmed pattern per non-empty line', () => {
    expect(sitesOfText(' a.com \n\n *.b.com\n')).toEqual(['a.com', '*.b.com']);
  });
});

const site = (id: string, sites: string[], enabled = true): Item => ({ id, sites, enabled });
const global = (id: string, enabled = true): Item => ({ id, enabled });

interface Item {
  id: string;
  enabled: boolean;
  sites?: string[];
}

describe('tiers', () => {
  const list = [
    global('g1'),
    site('s1', ['a.com']),
    site('s2', ['b.com']),
    global('g2'),
    site('s3', ['*.a.com']),
  ];

  it('empty sites is global', () => {
    expect(isSiteScoped({ sites: [] })).toBe(false);
    expect(isSiteScoped({})).toBe(false);
    expect(appliesTo({}, 'https://x.com')).toBe(true);
    expect(appliesTo({ sites: ['a.com'] }, 'https://x.com')).toBe(false);
    expect(appliesTo({ sites: ['a.com'] }, undefined)).toBe(false);
  });

  it('orders matching site items before global ones, each in list order', () => {
    expect(orderForOrigin(list, 'https://a.com').map((i) => i.id)).toEqual([
      's1',
      's3',
      'g1',
      'g2',
    ]);
    expect(orderForOrigin(list, undefined).map((i) => i.id)).toEqual(['g1', 'g2']);
  });

  it('lists the site items for an origin', () => {
    expect(siteItemsFor(list, 'https://www.a.com').map((i) => i.id)).toEqual(['s3']);
  });

  it('moves within a tier only, keeping site items first', () => {
    expect(moveInTier(list, 's3', 's1').map((i) => i.id)).toEqual(['s3', 's1', 's2', 'g1', 'g2']);
    expect(moveInTier(list, 'g1', undefined).map((i) => i.id)).toEqual([
      's1',
      's2',
      's3',
      'g2',
      'g1',
    ]);
    // Dropping onto the other tier changes nothing.
    expect(moveInTier(list, 'g1', 's1')).toEqual(list);
  });
});

describe('origins', () => {
  it('turns typed input into an origin', () => {
    expect(originOfInput('example.com')).toBe('https://example.com');
    expect(originOfInput(' http://localhost:3000/path ')).toBe('http://localhost:3000');
    expect(originOfInput('not a host')).toBeUndefined();
  });

  it('reads origins from granted match patterns, skipping wildcards', () => {
    expect(
      originsOfGrants([
        'https://example.com/*',
        'http://localhost:3000/*',
        '<all_urls>',
        '*://*.x.com/*',
      ]),
    ).toEqual(['https://example.com', 'http://localhost:3000']);
  });
});

describe('revocableOrigins', () => {
  it('lists runtime grants only: the manifest’s required patterns cannot be revoked', () => {
    expect(
      revocableOrigins(
        ['http://localhost/*', 'https://b.test/*', 'https://a.test/*', '<all_urls>'],
        ['http://localhost/*'],
      ),
    ).toEqual(['https://a.test', 'https://b.test']);
  });
});
