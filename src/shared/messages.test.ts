import { describe, expect, it } from 'vitest';
import {
  parseClassifyFrameResult,
  parseEngineRequest,
  parseFillFromSeedRequest,
  parseFillFrameRequest,
  parseFillFrameResult,
  parseFlatpickrSetDateRequest,
  parseFlatpickrSetDateResult,
  parseRevealFieldResult,
} from './messages';
import { TEST_JA_RECORD, TEST_RECORD } from './test-record';

describe('engine requests', () => {
  it('tells a classify request from a fill request', () => {
    expect(parseEngineRequest({ type: 'classify-frame' })).toEqual({ type: 'classify-frame' });
    const fill = { type: 'fill-frame', record: TEST_JA_RECORD };
    expect(parseEngineRequest(fill)).toEqual(fill);
    expect(parseEngineRequest({ type: 'classify' })).toBeUndefined();
  });
});

describe('classify-frame result', () => {
  it('accepts the field types (and split parts) the frame holds', () => {
    const result = {
      fields: [
        { fieldType: 'kanaFamily' },
        { fieldType: 'zip', part: { index: 0, of: 2 } },
        { fieldType: 'birthdate', part: 'year' },
        { fieldType: 'generic' },
      ],
    };
    expect(parseClassifyFrameResult(result)).toEqual(result);
  });

  it('rejects an unknown field type or a malformed part', () => {
    expect(parseClassifyFrameResult({ fields: [{ fieldType: 'iban' }] })).toBeUndefined();
    expect(
      parseClassifyFrameResult({ fields: [{ fieldType: 'zip', part: { index: 0, of: 1 } }] }),
    ).toBeUndefined();
  });
});

describe('fill-frame request', () => {
  it('accepts a request carrying the person record, EN or JA', () => {
    const request = { type: 'fill-frame', record: TEST_RECORD };
    expect(parseFillFrameRequest(request)).toEqual(request);
    const ja = { type: 'fill-frame', record: TEST_JA_RECORD };
    expect(parseFillFrameRequest(ja)).toEqual(ja);
  });

  it.each([
    ['another message type', { type: 'classify' }],
    ['a missing record', { type: 'fill-frame' }],
    [
      'a malformed record',
      { type: 'fill-frame', record: { ...TEST_RECORD, email: 'not-an-email' } },
    ],
    ['a non-object', 'fill-frame'],
  ])('rejects %s', (_name, input) => {
    expect(parseFillFrameRequest(input)).toBeUndefined();
  });
});

describe('frame fill result', () => {
  const valid = {
    url: 'http://app.localhost:5199/plain-form.html',
    fields: [
      {
        key: 'firstName',
        label: 'First name',
        value: 'Jane',
        outcome: 'filled',
        driver: 'text',
        fieldType: 'givenName',
        decidedBy: 'label',
      },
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
          fieldType: 'generic',
          decidedBy: 'generic',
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

  it('accepts the part of a split field', () => {
    const split = {
      ...valid,
      fields: [{ ...valid.fields[0], fieldType: 'birthdate', part: 'year', value: '1990' }],
    };
    expect(parseFillFrameResult(split)).toEqual(split);
  });

  it('rejects an unknown field type or signal', () => {
    const badType = { ...valid, fields: [{ ...valid.fields[0], fieldType: 'iban' }] };
    const badSignal = { ...valid, fields: [{ ...valid.fields[0], decidedBy: 'guess' }] };
    expect(parseFillFrameResult(badType)).toBeUndefined();
    expect(parseFillFrameResult(badSignal)).toBeUndefined();
  });

  it('rejects an unknown outcome', () => {
    const bad = { ...valid, fields: [{ ...valid.fields[0], outcome: 'maybe' }] };
    expect(parseFillFrameResult(bad)).toBeUndefined();
  });
});

describe('reveal-field', () => {
  it('is an engine request carrying the field key', () => {
    expect(parseEngineRequest({ type: 'reveal-field', key: 'email' })).toEqual({
      type: 'reveal-field',
      key: 'email',
    });
    expect(parseEngineRequest({ type: 'reveal-field' })).toBeUndefined();
  });

  it('answers whether the field was found', () => {
    expect(parseRevealFieldResult({ found: false })).toEqual({ found: false });
    expect(parseRevealFieldResult({})).toBeUndefined();
  });
});

describe('flatpickr-set-date', () => {
  it('carries the mark and an ISO date', () => {
    const request = { type: 'flatpickr-set-date', mark: 'abc', iso: '1990-04-05' };
    expect(parseFlatpickrSetDateRequest(request)).toEqual(request);
    expect(parseFlatpickrSetDateRequest({ ...request, iso: '04/05/1990' })).toBeUndefined();
    expect(parseFlatpickrSetDateResult({ outcome: 'set' })).toEqual({ outcome: 'set' });
    expect(parseFlatpickrSetDateResult(null)).toBeUndefined();
  });
});

describe('fill-from-seed request', () => {
  it('reads a tab, seed and locale', () => {
    const request = { type: 'fill-from-seed', tabId: 3, seed: 42, locale: 'ja' };
    expect(parseFillFromSeedRequest(request)).toEqual(request);
  });

  it.each([
    [{ type: 'fill-from-seed', tabId: 3, seed: -1, locale: 'ja' }],
    [{ type: 'fill-from-seed', tabId: 3, seed: 42, locale: 'fr' }],
    [{ type: 'refill', tabId: 3 }],
  ])('rejects %j', (request) => {
    expect(parseFillFromSeedRequest(request)).toBeUndefined();
  });
});
