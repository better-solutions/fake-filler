import { describe, expect, it } from 'vitest';
import { parseTabSession, tabSessionKey } from './session';

describe('tab session', () => {
  it('is keyed by tab id', () => {
    expect(tabSessionKey(42)).toBe('tab:42');
  });

  it('reads back a stored report', () => {
    const stored = {
      report: {
        pageUrl: 'http://app.localhost:5199/plain-form.html',
        filledAt: 1_764_300_000_000,
        fields: [
          {
            key: 'email',
            label: 'Email',
            value: 'Lorem',
            outcome: 'failed',
            driver: 'text',
            reason: 'page kept ""',
          },
        ],
      },
    };
    expect(parseTabSession(stored)).toEqual(stored);
  });

  it('treats missing or malformed storage as no session', () => {
    expect(parseTabSession(undefined)).toBeUndefined();
    expect(parseTabSession({ report: { pageUrl: 1 } })).toBeUndefined();
  });
});
