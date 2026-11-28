import { describe, expect, it } from 'vitest';
import { tabIdFromSearch } from './popup-tab';

describe('popup tab', () => {
  it('reads an explicit tab id from the query string', () => {
    expect(tabIdFromSearch('?tabId=1234')).toBe(1234);
  });

  it.each([[''], ['?tabId='], ['?tabId=abc'], ['?tabId=-1'], ['?tabId=1.5']])(
    'falls back to the active tab for %j',
    (search) => {
      expect(tabIdFromSearch(search)).toBeUndefined();
    },
  );
});
