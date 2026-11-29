import { afterEach, describe, expect, it } from 'vitest';
import { resolveLocale } from '../shared/locale';
import type { PersonRecord } from '../shared/record';
import type { FieldRule } from '../shared/rules';
import { TEST_JA_RECORD, TEST_RECORD } from '../shared/test-record';
import { classifyFrame, fillFrame } from './fill-frame';
import { RuleSet } from './rules';
import { el, first, mount } from './test-support';

afterEach(() => {
  document.body.replaceChildren();
});

const TODAY = new Date('2026-11-29T10:00:00');

let nextId = 0;
function rule(
  match: FieldRule['match'],
  action: FieldRule['action'],
  extra: Partial<FieldRule> = {},
): FieldRule {
  nextId += 1;
  return { id: `r${String(nextId)}`, name: '', enabled: true, match, action, ...extra };
}

function fill(rules: readonly FieldRule[], record: PersonRecord = TEST_RECORD) {
  const set = new RuleSet(rules);
  return fillFrame(document, { record, pick: first, rules: set, today: TODAY }).then((fields) => ({
    fields,
    errors: set.errors,
  }));
}

describe('field rules', () => {
  it('first matching rule wins, bypasses the classifier and names itself in the report', async () => {
    const host = mount(`
      <label>Email <input name="email" type="email"></label>
      <label>Notes <input name="notes"></label>
    `);
    const { fields } = await fill([
      rule(
        { label: 'email' },
        { kind: 'value', template: 'me+{seed}@company.com' },
        { name: 'QA mail' },
      ),
      rule({ name: 'email' }, { kind: 'value', template: 'never' }),
    ]);
    expect(el(host, '[name=email]', HTMLInputElement).value).toBe('me+16@company.com');
    expect(fields[0]).toMatchObject({
      decidedBy: 'rule',
      rule: { name: 'QA mail' },
      outcome: 'filled',
      value: 'me+16@company.com',
    });
    expect(fields[1]).toMatchObject({ decidedBy: 'label', fieldType: 'freeText' });
  });

  it('ignores disabled rules', async () => {
    mount(`<label>Email <input name="email"></label>`);
    const { fields } = await fill([rule({ name: 'email' }, { kind: 'skip' }, { enabled: false })]);
    expect(fields[0]).toMatchObject({ decidedBy: 'label', outcome: 'filled' });
  });

  it('requires every condition to hold, and treats /…/ as a regex', async () => {
    mount(`
      <input name="a1" class="x" aria-label="Code">
      <input name="b1" class="x" aria-label="Code">
    `);
    const { fields } = await fill([
      rule({ selector: '.x', name: '/^a\\d$/' }, { kind: 'value', template: 'hit' }),
    ]);
    expect(fields.map((f) => f.value)).toEqual(['hit', 'Lorem ipsum']);
  });

  it('skips a field, reported with the rule name', async () => {
    mount(`<label>Email <input name="email"></label>`);
    const { fields } = await fill([
      rule({ name: 'email' }, { kind: 'skip' }, { name: 'leave it' }),
    ]);
    expect(fields[0]).toMatchObject({ outcome: 'skipped', reason: 'rule: leave it' });
  });

  it('keeps fill-scope skips', async () => {
    mount(`<input name="email" disabled>`);
    const { fields } = await fill([rule({ name: 'email' }, { kind: 'value', template: 'x' })]);
    expect(fields[0]).toMatchObject({ outcome: 'skipped', reason: 'disabled', decidedBy: 'rule' });
  });

  it('truncates a value to maxlength and reports it adjusted', async () => {
    mount(`<input name="code" maxlength="3">`);
    const { fields } = await fill([rule({ name: 'code' }, { kind: 'value', template: 'abcdef' })]);
    expect(fields[0]).toMatchObject({
      outcome: 'adjusted',
      value: 'abc',
      reason: 'truncated to maxlength 3',
    });
  });

  it('matches a select by value, then text; never a random option', async () => {
    const host = mount(`
      <select name="plan"><option value="">-</option><option value="p1">Basic</option><option value="p2">Pro</option></select>
      <select name="tier"><option value="t1">Gold</option><option value="t2">Silver</option></select>
      <select name="size"><option value="s">Small</option></select>
    `);
    const { fields } = await fill([
      rule({ name: 'plan' }, { kind: 'value', template: 'p2' }),
      rule({ name: 'tier' }, { kind: 'value', template: 'Ｓｉｌｖｅｒ' }),
      rule({ name: 'size' }, { kind: 'value', template: 'Large' }),
    ]);
    expect(el(host, '[name=plan]', HTMLSelectElement).value).toBe('p2');
    expect(el(host, '[name=tier]', HTMLSelectElement).value).toBe('t2');
    expect(fields[2]).toMatchObject({ outcome: 'failed', reason: 'rule: no option "Large"' });
    expect(el(host, '[name=size]', HTMLSelectElement).value).toBe('s');
  });

  it('checks or unchecks a checkbox from on/off', async () => {
    const host = mount(
      `<input type="checkbox" name="news" checked><input type="checkbox" name="tos">`,
    );
    await fill([
      rule({ name: 'news' }, { kind: 'value', template: 'off' }),
      rule({ name: 'tos' }, { kind: 'value', template: '1' }),
    ]);
    expect(el(host, '[name=news]', HTMLInputElement).checked).toBe(false);
    expect(el(host, '[name=tos]', HTMLInputElement).checked).toBe(true);
  });

  it('forces a type, which goes through the format step with the rule format', async () => {
    const host = mount(`<input name="yomi">`);
    const { fields } = await fill(
      [
        rule(
          { name: 'yomi' },
          { kind: 'type', fieldType: 'kanaFamily', format: { script: 'hiragana' } },
        ),
      ],
      TEST_JA_RECORD,
    );
    expect(el(host, '[name=yomi]', HTMLInputElement).value).toMatch(/^\p{Script=Hiragana}+$/u);
    expect(fields[0]).toMatchObject({ fieldType: 'kanaFamily', decidedBy: 'rule' });
  });

  it('forms a split group from a type rule without part matching several fields', async () => {
    const host = mount(`<form><input class="z"> - <input class="z"></form>`);
    const rules = [rule({ selector: '.z' }, { kind: 'type', fieldType: 'zip' })];
    const typed = classifyFrame(document, undefined, new RuleSet(rules));
    expect(typed).toEqual([
      { fieldType: 'zip', part: { index: 0, of: 2 } },
      { fieldType: 'zip', part: { index: 1, of: 2 } },
    ]);
    // A split zip is JA-only, so it forces JA like the classifier's would.
    expect(resolveLocale('en', typed).locale).toBe('ja');
    await fill(rules, TEST_JA_RECORD);
    const [a, b] = Array.from(host.querySelectorAll('input'), (i) => i.value);
    expect(`${a ?? ''}-${b ?? ''}`).toBe(TEST_JA_RECORD.address.zip);
  });

  it('reports a throwing selector once and carries on', async () => {
    mount(`<input name="a"><input name="b">`);
    const { fields, errors } = await fill([
      rule({ selector: 'input:nope(' }, { kind: 'skip' }, { name: 'bad' }),
      rule({ name: 'b' }, { kind: 'value', template: 'ok' }),
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('rule "bad"');
    expect(fields.map((f) => f.value)).toEqual(['Lorem ipsum', 'ok']);
  });
});
