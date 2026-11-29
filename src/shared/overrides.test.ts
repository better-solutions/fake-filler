import { describe, expect, it } from 'vitest';
import {
  applyOverrides,
  displayOverrideName,
  parseOverrideJson,
  describeShadowed,
  shadowedOverrides,
  validateOverride,
  type RecordOverride,
} from './overrides';
import { TEST_JA_RECORD, TEST_RECORD } from './test-record';

const TODAY = new Date(2026, 10, 29);
const SAMPLES = [TEST_RECORD, TEST_JA_RECORD];

function override(partial: Partial<RecordOverride> = {}): RecordOverride {
  return {
    id: 'o1',
    name: 'QA catch-all',
    enabled: true,
    key: 'email',
    template: 'me+{seed}@company.com',
    ...partial,
  };
}

describe('validateOverride', () => {
  it('accepts a plus-address email template', () => {
    expect(validateOverride(override(), SAMPLES, TODAY)).toEqual([]);
  });

  it('rejects unknown placeholders', () => {
    expect(validateOverride(override({ template: 'x{nope}@a.com' }), SAMPLES, TODAY)).toEqual([
      { path: 'template', message: 'Unknown placeholder {nope}' },
    ]);
  });

  it('rejects an email override that does not render to an email', () => {
    expect(validateOverride(override({ template: 'not-an-email' }), SAMPLES, TODAY)).toEqual([
      { path: 'template', message: 'Renders "not-an-email", not a valid email' },
    ]);
  });

  it('checks every sample, so a kanji placeholder fails for the JA person', () => {
    const issues = validateOverride(override({ template: '{familyKanji}x@a.com' }), SAMPLES, TODAY);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('not a valid email');
  });

  it('rejects an empty template', () => {
    expect(validateOverride(override({ key: 'company', template: ' ' }), SAMPLES, TODAY)).toEqual([
      { path: 'template', message: 'Enter a value template' },
    ]);
  });

  it('lets other keys render anything', () => {
    expect(
      validateOverride(override({ key: 'username', template: 'qa_{digits:4}' }), SAMPLES, TODAY),
    ).toEqual([]);
  });
});

describe('applyOverrides', () => {
  it('makes the override the canonical record value', () => {
    const { record, applied, shadowed } = applyOverrides(TEST_RECORD, [override()], TODAY);
    expect(record.email).toBe(`me+${(42).toString(36)}@company.com`);
    expect(applied).toEqual([
      { key: 'email', id: 'o1', name: 'QA catch-all', value: record.email },
    ]);
    expect(shadowed).toEqual([]);
  });

  it('sets username, company name and phone', () => {
    const { record } = applyOverrides(
      TEST_JA_RECORD,
      [
        override({ id: 'u', key: 'username', template: 'qa{seed}' }),
        override({ id: 'c', key: 'company', template: 'QA株式会社' }),
        override({ id: 'p', key: 'phone', template: '090-0000-{digits:4}' }),
      ],
      TODAY,
    );
    expect(record.username).toBe(`qa${(42).toString(36)}`);
    expect(record.company.name).toBe('QA株式会社');
    expect(record.phone).toMatch(/^090-0000-\d{4}$/);
    expect(record.name).toEqual(TEST_JA_RECORD.name);
  });

  it('lets the first enabled override per key win and shadows the rest', () => {
    const { record, applied, shadowed } = applyOverrides(
      TEST_RECORD,
      [
        override({ id: 'off', name: 'Off', enabled: false, template: 'off@a.com' }),
        override({ id: 'a', name: 'First', template: 'first@a.com' }),
        override({ id: 'b', name: 'Second', template: 'second@a.com' }),
      ],
      TODAY,
    );
    expect(record.email).toBe('first@a.com');
    expect(applied.map((o) => o.id)).toEqual(['a']);
    expect(shadowed).toEqual([{ key: 'email', id: 'b', name: 'Second', by: 'First' }]);
  });

  it('leaves out and reports an email override that renders invalid for this person', () => {
    const { record, applied, invalid } = applyOverrides(
      TEST_JA_RECORD,
      [override({ template: '{familyKanji}@a.com' })],
      TODAY,
    );
    expect(record.email).toBe(TEST_JA_RECORD.email);
    expect(applied).toEqual([]);
    expect(invalid).toEqual([
      {
        key: 'email',
        id: 'o1',
        name: 'QA catch-all',
        value: `${TEST_JA_RECORD.name.family}@a.com`,
      },
    ]);
  });
});

describe('names and JSON', () => {
  it('generates a name from key and template', () => {
    expect(displayOverrideName(override({ name: ' ' }))).toBe('email = me+{seed}@company.com');
  });

  it('round-trips through JSON and rejects other keys', () => {
    expect(parseOverrideJson(JSON.stringify(override()))).toEqual({
      ok: true,
      override: override(),
    });
    const bad = parseOverrideJson(JSON.stringify({ ...override(), key: 'name' }));
    expect(bad.ok).toBe(false);
  });
});

describe('shadowedOverrides', () => {
  it('lists later enabled overrides per key', () => {
    expect(
      shadowedOverrides([
        override({ id: 'a', name: 'A' }),
        override({ id: 'x', key: 'phone', name: 'X' }),
        override({ id: 'b', name: 'B', enabled: false }),
        override({ id: 'c', name: 'C' }),
      ]),
    ).toEqual([{ key: 'email', id: 'c', name: 'C', by: 'A' }]);
  });

  it('names the layers of the shadowed and the winning override', () => {
    const [shadowed] = shadowedOverrides([
      { ...override({ id: 'm', name: 'My inbox' }), layer: 'mine' },
      { ...override({ id: 't', name: 'QA catch-all' }), layer: 'team' },
    ]);
    expect(shadowed).toEqual({
      key: 'email',
      id: 't',
      name: 'QA catch-all',
      by: 'My inbox',
      layer: 'team',
      byLayer: 'mine',
    });
    expect(shadowed && describeShadowed(shadowed)).toBe(
      'email: team “QA catch-all” shadowed by mine “My inbox”',
    );
  });
});
