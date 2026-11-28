import { describe, expect, it } from 'vitest';
import { parseTabSession, tabSessionKey } from './session';
import { TEST_JA_RECORD, TEST_RECORD } from './test-record';

describe('tab session', () => {
  it('is keyed by tab id', () => {
    expect(tabSessionKey(42)).toBe('tab:42');
  });

  it('reads back a stored report', () => {
    const stored = {
      record: TEST_RECORD,
      report: {
        pageUrl: 'http://app.localhost:5199/plain-form.html',
        filledAt: 1_764_300_000_000,
        seed: TEST_RECORD.seed,
        locale: { locale: 'en' },
        fields: [
          {
            key: 'email',
            label: 'Email',
            value: 'Lorem',
            outcome: 'failed',
            driver: 'text',
            fieldType: 'email',
            decidedBy: 'type',
            reason: 'page kept ""',
          },
        ],
      },
    };
    expect(parseTabSession(stored)).toEqual(stored);
  });

  it('reads back a JA fill with the field that upgraded its locale', () => {
    const stored = {
      record: TEST_JA_RECORD,
      report: {
        pageUrl: 'http://app.localhost:5199/ja-signup.html',
        filledAt: 1_764_300_000_000,
        seed: TEST_JA_RECORD.seed,
        locale: { locale: 'ja', upgrade: { from: 'en', because: 'kanaFamily' } },
        fields: [],
      },
    };
    expect(parseTabSession(stored)).toEqual(stored);
  });

  it('treats missing or malformed storage as no session', () => {
    expect(parseTabSession(undefined)).toBeUndefined();
    expect(parseTabSession({ report: { pageUrl: 1 } })).toBeUndefined();
    expect(parseTabSession({ record: TEST_RECORD })).toBeUndefined();
  });
});
