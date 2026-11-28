import { describe, expect, it } from 'vitest';
import { parseFillFrameRequest, parseFillFrameResult } from './messages';
import { TEST_RECORD } from './test-record';

describe('fill-frame request', () => {
  it('accepts a request carrying the person record', () => {
    const request = { type: 'fill-frame', record: TEST_RECORD };
    expect(parseFillFrameRequest(request)).toEqual(request);
  });

  it.each([
    ['another message type', { type: 'classify' }],
    ['a missing record', { type: 'fill-frame' }],
    ['a malformed record', { type: 'fill-frame', record: { ...TEST_RECORD, phone: '555-1234' } }],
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
