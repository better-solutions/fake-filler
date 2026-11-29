import { describe, expect, it } from 'vitest';
import { grantPatterns, mergeFrameFields, unreachableOrigins } from './frames';
import type { FieldResult } from './report';

describe('unreachableOrigins', () => {
  it('lists the origins of frames the engine was not injected into, once each, in frame order', () => {
    const frames = [
      { frameId: 0, url: 'http://app.localhost:5199/frames.html' },
      { frameId: 3, url: 'http://other.localhost:5199/child.html' },
      { frameId: 4, url: 'about:blank' },
      { frameId: 5, url: 'http://other.localhost:5199/second.html' },
      { frameId: 6, url: 'https://pay.example.com/card' },
    ];
    expect(unreachableOrigins(frames, [0, 4])).toEqual([
      'http://other.localhost:5199',
      'https://pay.example.com',
    ]);
  });

  it('leaves out frames with no grantable origin', () => {
    const frames = [
      { frameId: 1, url: 'about:blank' },
      { frameId: 2, url: 'about:srcdoc' },
      { frameId: 3, url: 'data:text/html,hi' },
      { frameId: 4, url: 'chrome-error://chromewebdata/' },
      { frameId: 5, url: '' },
    ];
    expect(unreachableOrigins(frames, [])).toEqual([]);
  });

  it('is empty when every frame was reached', () => {
    expect(unreachableOrigins([{ frameId: 0, url: 'https://a.test/' }], [0])).toEqual([]);
  });
});

describe('grantPatterns', () => {
  it('asks for scheme://host/* per origin; match patterns ignore the port', () => {
    expect(
      grantPatterns([
        'http://other.localhost:5199',
        'https://pay.example.com',
        'http://other.localhost:3000',
      ]),
    ).toEqual(['http://other.localhost/*', 'https://pay.example.com/*']);
  });
});

describe('mergeFrameFields', () => {
  const field = (key: string): FieldResult => ({
    key,
    label: key,
    value: 'v',
    outcome: 'filled',
    driver: 'text',
    fieldType: 'generic',
    decidedBy: 'generic',
  });

  it('keeps frame order, tagging every child frame field with its frame', () => {
    expect(
      mergeFrameFields([
        { frameId: 0, fields: [field('a')] },
        { frameId: 7, fields: [field('a'), field('b')] },
      ]),
    ).toEqual([field('a'), { ...field('a'), frameId: 7 }, { ...field('b'), frameId: 7 }]);
  });
});
