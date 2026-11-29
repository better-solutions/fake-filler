import { describe, expect, it } from 'vitest';
import type { FieldRule } from '../shared/rules';
import { TEST_JA_RECORD, TEST_RECORD } from '../shared/test-record';
import { draftOf, emptyDraft, ruleOf, sampleOf } from './draft';

const TODAY = new Date('2026-11-29T10:00:00');

describe('rule drafts', () => {
  it('leaves blank conditions out and trims the rest', () => {
    const draft = { ...emptyDraft('x'), label: ' email ', template: 'a@b.c' };
    expect(ruleOf(draft)).toEqual({
      ok: true,
      rule: {
        id: 'x',
        name: '',
        enabled: true,
        match: { label: 'email' },
        action: { kind: 'value', template: 'a@b.c' },
      },
    });
  });

  it('keeps sites one per line and round-trips them', () => {
    const draft = { ...emptyDraft('x', ['a.com']), sites: ' a.com \n\n*.b.com', name: 'n' };
    const result = ruleOf(draft);
    expect(result).toMatchObject({ ok: true, rule: { sites: ['a.com', '*.b.com'] } });
    if (result.ok) expect(draftOf(result.rule).sites).toBe('a.com\n*.b.com');
    expect(emptyDraft('y', ['a.com', 'b.com']).sites).toBe('a.com\nb.com');
  });

  it('keeps only format options that apply to the type, and a 1-based slice part', () => {
    const draft = {
      ...emptyDraft('x'),
      action: 'type' as const,
      fieldType: 'phone' as const,
      part: 'slice' as const,
      partIndex: '2',
      partOf: '3',
      script: 'hiragana' as const,
      hyphens: 'off' as const,
    };
    const result = ruleOf(draft);
    expect(result).toMatchObject({
      ok: true,
      rule: {
        action: {
          kind: 'type',
          fieldType: 'phone',
          part: { index: 1, of: 3 },
          format: { hyphens: false },
        },
      },
    });
  });

  it('rejects a slice part out of range', () => {
    const draft = {
      ...emptyDraft('x'),
      action: 'type' as const,
      part: 'slice' as const,
      partIndex: '3',
      partOf: '2',
    };
    expect(ruleOf(draft)).toMatchObject({ ok: false, path: 'action.part' });
  });

  it('round-trips a rule', () => {
    const rule: FieldRule = {
      id: 'r',
      name: 'Kana',
      enabled: false,
      match: { selector: '#k', name: '/kana/' },
      action: {
        kind: 'type',
        fieldType: 'kanaFamily',
        format: { script: 'hiragana', width: 'full' },
      },
    };
    expect(ruleOf(draftOf(rule))).toEqual({ ok: true, rule });
  });
});

describe('sampleOf', () => {
  const base: FieldRule = {
    id: 'r',
    name: '',
    enabled: true,
    match: { label: 'x' },
    action: { kind: 'skip' },
  };

  it('renders a value template for EN and JA', () => {
    const rule: FieldRule = {
      ...base,
      action: { kind: 'value', template: '{familyKanji}|{given}' },
    };
    expect(sampleOf(rule, TEST_RECORD, TODAY)).toBe('|jane');
    expect(sampleOf(rule, TEST_JA_RECORD, TODAY)).toBe(
      `${TEST_JA_RECORD.name.family}|${TEST_JA_RECORD.name.romaji.given.toLowerCase()}`,
    );
  });

  it('renders a forced type through the format step', () => {
    const rule: FieldRule = {
      ...base,
      action: { kind: 'type', fieldType: 'zip', format: { hyphens: false } },
    };
    expect(sampleOf(rule, TEST_JA_RECORD, TODAY)).toBe(TEST_JA_RECORD.address.zip.replace('-', ''));
  });
});

describe('draft edge cases', () => {
  const base: FieldRule = {
    id: 'r',
    name: '',
    enabled: true,
    match: { label: 'x' },
    action: { kind: 'skip' },
  };

  it('round-trips value, skip, date-part and slice-part rules', () => {
    const rules: FieldRule[] = [
      { ...base, action: { kind: 'value', template: 'a' } },
      base,
      {
        ...base,
        action: { kind: 'type', fieldType: 'birthdate', part: 'month', format: { date: 'yyyy' } },
      },
      {
        ...base,
        action: {
          kind: 'type',
          fieldType: 'zip',
          part: { index: 1, of: 2 },
          format: { hyphens: true, width: 'half' },
        },
      },
    ];
    for (const rule of rules) expect(ruleOf(draftOf(rule))).toEqual({ ok: true, rule });
  });

  it('samples a skip and a type the record has nothing for', () => {
    expect(sampleOf(base, TEST_RECORD, TODAY)).toBe('(left untouched)');
    const prefecture: FieldRule = { ...base, action: { kind: 'type', fieldType: 'prefecture' } };
    expect(sampleOf(prefecture, TEST_RECORD, TODAY)).toBe('(no prefecture in this record)');
  });
});
