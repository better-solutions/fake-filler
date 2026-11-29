import { describe, expect, it } from 'vitest';
import { MAX_SEED } from './prng';
import { parseSeedInput, seedTabChoices } from './seed-tool';

describe('parseSeedInput', () => {
  it.each([
    ['20261128', 20261128],
    ['  42 \n', 42],
    ['0', 0],
    [String(MAX_SEED), MAX_SEED],
  ])('reads %j as a seed', (input, seed) => {
    expect(parseSeedInput(input)).toBe(seed);
  });

  it.each([[''], ['  '], ['abc'], ['-1'], ['1.5'], ['1e3'], [String(MAX_SEED + 1)], ['12 34']])(
    'rejects %j',
    (input) => {
      expect(parseSeedInput(input)).toBeUndefined();
    },
  );
});

describe('seedTabChoices', () => {
  const granted = (origin: string): boolean => origin === 'https://app.example';

  it('lets only tabs on a granted origin be picked', () => {
    const choices = seedTabChoices(
      [
        { id: 1, url: 'https://app.example/signup', title: 'Sign up' },
        { id: 2, url: 'https://other.example/', title: 'Other' },
        { id: 3, title: 'Hidden' },
        { id: 4, url: 'chrome://extensions/', title: 'Extensions' },
        { url: 'https://app.example/x', title: 'No id' },
      ],
      granted,
    );
    expect(choices).toEqual([
      {
        tabId: 1,
        label: 'Sign up',
        origin: 'https://app.example',
        restricted: false,
        selectable: true,
      },
      {
        tabId: 2,
        label: 'Other',
        origin: 'https://other.example',
        restricted: false,
        selectable: false,
      },
      { tabId: 3, label: 'Hidden', origin: undefined, restricted: false, selectable: false },
      { tabId: 4, label: 'Extensions', origin: undefined, restricted: true, selectable: false },
    ]);
  });

  it('labels an untitled tab by its URL, else its id', () => {
    expect(
      seedTabChoices([{ id: 7, url: 'https://app.example/a' }, { id: 8 }], granted).map(
        ({ label }) => label,
      ),
    ).toEqual(['https://app.example/a', 'Tab 8']);
  });
});
