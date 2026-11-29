import { describe, expect, it } from 'vitest';
import {
  applicableFormats,
  checkboxState,
  domSelectorValid,
  displayName,
  formatHintsOfRule,
  generatedName,
  matchesText,
  parseRuleJson,
  pasteRule,
  renderTemplate,
  ruleToJson,
  validateRule,
  unknownPlaceholders,
  upsertById,
  type FieldRule,
  unmatchedSiteRules,
} from './rules';
import { defaultConfig, readConfig, withRules } from './settings';
import { TEST_JA_RECORD, TEST_RECORD } from './test-record';

const TODAY = new Date('2026-11-29T10:00:00Z');

function rule(overrides: Partial<FieldRule> = {}): FieldRule {
  return {
    id: 'r1',
    name: '',
    enabled: true,
    match: { label: 'email' },
    action: { kind: 'value', template: 'me+{seed}@company.com' },
    ...overrides,
  };
}

describe('renderTemplate', () => {
  it('renders the closed placeholder set from an EN record', () => {
    expect(
      renderTemplate(
        '{given}.{family}-{seed}-{date}-[{givenKanji}{familyKana}]',
        TEST_RECORD,
        TODAY,
      ),
    ).toBe('jane.doe-16-20261129-[]');
  });

  it('renders kanji, kana and Hepburn from a JA record', () => {
    const { name } = TEST_JA_RECORD;
    expect(
      renderTemplate(
        '{familyKanji}{givenKanji} {familyKana}{givenKana} {given}',
        TEST_JA_RECORD,
        TODAY,
      ),
    ).toBe(
      `${name.family}${name.given} ${name.kana.family}${name.kana.given} ${name.romaji.given.toLowerCase()}`,
    );
  });

  it('renders {digits:N} as N seeded digits, the same for the same record', () => {
    const once = renderTemplate('{digits:4}-{digits:2}', TEST_RECORD, TODAY);
    expect(once).toMatch(/^\d{4}-\d{2}$/);
    expect(renderTemplate('{digits:4}-{digits:2}', TEST_RECORD, TODAY)).toBe(once);
  });

  it('keeps a fixed value as it is', () => {
    expect(renderTemplate('hello', TEST_RECORD, TODAY)).toBe('hello');
  });
});

describe('matchesText', () => {
  it('treats plain text as "contains" after normalisation', () => {
    expect(matchesText('Ｅｍａｉｌ', 'Your E-mail address: email')).toBe(true);
    expect(matchesText('phone', 'Email')).toBe(false);
  });

  it('treats /…/ as a case-insensitive regex', () => {
    expect(matchesText('/^e-?mail$/', 'E-Mail')).toBe(true);
    expect(matchesText('/^mail$/', 'email')).toBe(false);
  });
});

describe('validateRule', () => {
  const selectorOk = (selector: string): boolean => !selector.includes('!!');

  it('accepts a well-formed rule', () => {
    expect(validateRule(rule(), selectorOk)).toEqual([]);
  });

  it('reports path-level errors', () => {
    expect(validateRule(rule({ match: {} }), selectorOk)).toEqual([
      { path: 'match', message: 'Add at least one condition: selector, label or name' },
    ]);
    expect(validateRule(rule({ match: { label: '/(/' } }), selectorOk)).toEqual([
      expect.objectContaining({ path: 'match.label' }),
    ]);
    expect(validateRule(rule({ match: { selector: 'a!!' } }), selectorOk)).toEqual([
      { path: 'match.selector', message: 'Invalid CSS selector' },
    ]);
    expect(
      validateRule(rule({ action: { kind: 'value', template: '{given}{nope}' } }), selectorOk),
    ).toEqual([{ path: 'action.template', message: 'Unknown placeholder {nope}' }]);
  });

  it('rejects a checkbox value other than on/off/true/false/1/0', () => {
    const checkbox = { selector: 'input[type=checkbox]' };
    expect(
      validateRule(
        rule({ match: checkbox, action: { kind: 'value', template: 'yes' } }),
        selectorOk,
      ),
    ).toEqual([
      { path: 'action.template', message: 'A checkbox takes on, off, true, false, 1 or 0' },
    ]);
    expect(
      validateRule(
        rule({ match: checkbox, action: { kind: 'value', template: 'off' } }),
        selectorOk,
      ),
    ).toEqual([]);
  });

  it('rejects a format option that does not apply to the type', () => {
    expect(
      validateRule(
        rule({ action: { kind: 'type', fieldType: 'email', format: { script: 'hiragana' } } }),
        selectorOk,
      ),
    ).toEqual([{ path: 'action.format.script', message: 'email takes no script option' }]);
  });
});

describe('checkboxState', () => {
  it('reads on/off words', () => {
    expect(checkboxState('ON')).toBe(true);
    expect(checkboxState('0')).toBe(false);
    expect(checkboxState('maybe')).toBeUndefined();
  });
});

describe('names', () => {
  it('generates a name from matcher and action', () => {
    expect(generatedName(rule())).toBe('label "email" → value me+{seed}@company.com');
    expect(
      generatedName(rule({ match: { selector: '#a', name: '/x/' }, action: { kind: 'skip' } })),
    ).toBe('selector "#a", name "/x/" → skip');
    expect(
      generatedName(
        rule({ action: { kind: 'type', fieldType: 'zip', part: { index: 0, of: 2 } } }),
      ),
    ).toBe('label "email" → zip 1/2');
  });

  it('uses the given name when there is one', () => {
    expect(displayName(rule({ name: 'QA mail' }))).toBe('QA mail');
    expect(displayName(rule({ name: '  ' }))).toBe(generatedName(rule()));
  });
});

describe('applicableFormats', () => {
  it('offers only the options that apply to the field type', () => {
    expect(applicableFormats('kanaFamily')).toEqual(['script', 'width']);
    expect(applicableFormats('phone')).toEqual(['width', 'hyphens']);
    expect(applicableFormats('birthdate')).toEqual(['date']);
    expect(applicableFormats('email')).toEqual([]);
  });

  it('turns a rule format into format hints', () => {
    expect(
      formatHintsOfRule({ script: 'hiragana', width: 'half', hyphens: false, date: 'yyyy/mm/dd' }),
    ).toEqual({ script: 'hiragana', width: 'half', noHyphen: true, datePattern: 'yyyy/mm/dd' });
  });
});

describe('list operations', () => {
  it('round-trips a rule through JSON, id included', () => {
    const json = ruleToJson(rule({ id: 'abc' }));
    expect(json).toContain('"id": "abc"');
    expect(parseRuleJson(json)).toEqual({ ok: true, rule: rule({ id: 'abc' }) });
  });

  it('rejects JSON that is not a rule', () => {
    expect(parseRuleJson('{')).toMatchObject({ ok: false });
    expect(parseRuleJson('{"id":"x"}')).toMatchObject({ ok: false });
  });

  it('gives a pasted rule with a colliding id a new one', () => {
    const existing = [rule({ id: 'a' })];
    const pasted = pasteRule(existing, rule({ id: 'a' }), () => 'fresh');
    expect(pasted.map((r) => r.id)).toEqual(['a', 'fresh']);
    expect(pasteRule(existing, rule({ id: 'b' }), () => 'fresh').map((r) => r.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('more rule helpers', () => {
  it('passes every selector without a DOM', () => {
    expect(domSelectorValid('a!!')).toBe(true);
  });

  it('rejects out-of-range digits and a bad name regex', () => {
    expect(unknownPlaceholders('{digits:0}{digits:21}{digits:3}')).toEqual([
      'digits:0',
      'digits:21',
    ]);
    expect(validateRule(rule({ match: { name: '/[/' } }))).toEqual([
      expect.objectContaining({ path: 'match.name' }),
    ]);
  });

  it('adds or replaces a rule by id', () => {
    const a = rule({ id: 'a' });
    expect(upsertById([a], { ...a, name: 'x' })).toEqual([{ ...a, name: 'x' }]);
    expect(upsertById([a], rule({ id: 'b' })).map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('describes a matcher with no condition', () => {
    expect(generatedName(rule({ match: {}, action: { kind: 'type', fieldType: 'zip' } }))).toBe(
      'no condition → zip',
    );
  });

  it('stores rules in the personal layer, validated', () => {
    const config = withRules(defaultConfig(), [rule()]);
    expect(readConfig(config, () => undefined).personal.rules).toEqual([rule()]);
    const broken = { ...config, personal: { ...config.personal, rules: [{ id: 'x' }] } };
    expect(readConfig(broken, () => undefined).personal.rules).toEqual([]);
  });
});

const siteItem = (id: string, sites: string[], enabled = true) => ({ id, sites, enabled });
const globalItem = (id: string, enabled = true) => ({ id, enabled });

describe('unmatchedSiteRules', () => {
  it('names enabled site rules for the origin that decided no field', () => {
    const rules = [
      {
        ...siteItem('s1', ['a.com']),
        name: 'one',
        match: { name: 'x' },
        action: { kind: 'skip' as const },
      },
      {
        ...siteItem('s2', ['a.com']),
        name: 'two',
        match: { name: 'y' },
        action: { kind: 'skip' as const },
      },
      {
        ...siteItem('s3', ['a.com'], false),
        name: '',
        match: { name: 'z' },
        action: { kind: 'skip' as const },
      },
      { ...globalItem('g'), name: 'g', match: { name: 'z' }, action: { kind: 'skip' as const } },
    ];
    expect(
      unmatchedSiteRules(rules, 'https://a.com', [{ rule: { id: 's1', name: 'one' } }, {}]),
    ).toEqual([{ id: 's2', name: 'two' }]);
  });
});

describe('rule sites', () => {
  it('rejects a pasted rule with a path in its sites', () => {
    const json = JSON.stringify({ ...rule({ id: 'p' }), sites: ['example.com/login'] });
    expect(parseRuleJson(json)).toMatchObject({ ok: false });
  });
});
