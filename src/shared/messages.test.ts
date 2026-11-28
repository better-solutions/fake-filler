import { describe, expect, it } from 'vitest';
import { parseFillFrameRequest, parseFillFrameResult } from './messages';

describe('fill-frame request', () => {
  it('accepts a request carrying the value to write', () => {
    expect(parseFillFrameRequest({ type: 'fill-frame', value: 'Lorem' })).toEqual({
      type: 'fill-frame',
      value: 'Lorem',
    });
  });

  it.each([
    ['another message type', { type: 'classify' }],
    ['a missing value', { type: 'fill-frame' }],
    ['a non-string value', { type: 'fill-frame', value: 3 }],
    ['a non-object', 'fill-frame'],
  ])('rejects %s', (_name, input) => {
    expect(parseFillFrameRequest(input)).toBeUndefined();
  });
});

describe('frame fill result', () => {
  const valid = {
    url: 'http://app.localhost:5199/plain-form.html',
    fields: [{ key: 'firstName', label: 'First name', value: 'Lorem', outcome: 'filled' }],
  };

  it('accepts what the engine reports for one frame', () => {
    expect(parseFillFrameResult(valid)).toEqual(valid);
  });

  it('rejects an unknown outcome', () => {
    const bad = { ...valid, fields: [{ ...valid.fields[0], outcome: 'maybe' }] };
    expect(parseFillFrameResult(bad)).toBeUndefined();
  });
});
