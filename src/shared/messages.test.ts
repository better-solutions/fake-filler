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
    fields: [
      { key: 'firstName', label: 'First name', value: 'Lorem', outcome: 'filled', driver: 'text' },
    ],
  };

  it('accepts what the engine reports for one frame', () => {
    expect(parseFillFrameResult(valid)).toEqual(valid);
  });

  it('accepts a skipped field with its reason', () => {
    const skipped = {
      ...valid,
      fields: [
        {
          key: 'csrf',
          label: '',
          value: '',
          outcome: 'skipped',
          driver: 'text',
          reason: 'hidden input',
        },
      ],
    };
    expect(parseFillFrameResult(skipped)).toEqual(skipped);
  });

  it('rejects a field without its driver', () => {
    const bad = { ...valid, fields: [{ key: 'a', label: '', value: '', outcome: 'filled' }] };
    expect(parseFillFrameResult(bad)).toBeUndefined();
  });

  it('rejects an unknown outcome', () => {
    const bad = { ...valid, fields: [{ ...valid.fields[0], outcome: 'maybe' }] };
    expect(parseFillFrameResult(bad)).toBeUndefined();
  });
});
