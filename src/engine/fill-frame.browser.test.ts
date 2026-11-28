import { afterEach, describe, expect, it } from 'vitest';
import { TEST_JA_RECORD, TEST_RECORD, withoutBuilding } from '../shared/test-record';
import { classifyFrame, fillFields, fillFrame } from './fill-frame';
import { passwordFrom } from './format/value';
import { mount, el, first } from './test-support';

afterEach(() => {
  document.body.replaceChildren();
});

/** Drive every field with one fixed wanted value, so these tests exercise the drivers alone. */
const fill = (pick = first) => fillFields(document, () => 'Lorem', pick);

describe('fillFrame — text-like controls', () => {
  it('fills text inputs and textareas and reports each as filled', async () => {
    const host = mount(`
      <form>
        <label for="first">First name</label><input id="first" type="text">
        <label>Nickname <input name="nick"></label>
        <textarea name="bio" aria-label="Bio"></textarea>
      </form>
    `);

    const results = await fill();

    expect(el(host, '#first', HTMLInputElement).value).toBe('Lorem');
    expect(el(host, '[name=nick]', HTMLInputElement).value).toBe('Lorem');
    expect(el(host, '[name=bio]', HTMLTextAreaElement).value).toBe('Lorem');
    expect(results).toEqual([
      {
        key: 'first',
        label: 'First name',
        value: 'Lorem',
        outcome: 'filled',
        driver: 'text',
        fieldType: 'givenName',
        decidedBy: 'label',
      },
      {
        key: 'nick',
        label: 'Nickname',
        value: 'Lorem',
        outcome: 'filled',
        driver: 'text',
        fieldType: 'generic',
        decidedBy: 'generic',
      },
      {
        key: 'bio',
        label: 'Bio',
        value: 'Lorem',
        outcome: 'filled',
        driver: 'text',
        fieldType: 'freeText',
        decidedBy: 'label',
      },
    ]);
  });

  it('fills generically with a value the input type accepts', async () => {
    const host = mount(`
      <input name="mail" type="email">
      <input name="age" type="number" min="18" max="30">
      <input name="born" type="date">
      <input name="phone" type="tel">
    `);

    // Nothing wanted: every field is filled generically, by its input type.
    const results = await fillFields(document, () => undefined, first);

    expect(results.every((r) => r.outcome === 'generic')).toBe(true);
    expect(el(host, '[name=mail]', HTMLInputElement).value).toBe('lorem.ipsum@example.com');
    expect(el(host, '[name=age]', HTMLInputElement).value).toBe('30');
    expect(el(host, '[name=born]', HTMLInputElement).value).toBe('1990-04-05');
    expect(el(host, '[name=phone]', HTMLInputElement).value).toBe('555-0100');
  });

  it('fires focus → input → change → blur, in user order', async () => {
    const host = mount(`<input id="name" type="text">`);
    const input = el(host, '#name', HTMLInputElement);
    const seen: string[] = [];
    for (const type of ['focus', 'focusin', 'input', 'change', 'blur', 'focusout']) {
      input.addEventListener(type, () => seen.push(`${type}:${input.value}`));
    }

    await fill();

    expect(seen).toEqual([
      'focus:',
      'focusin:',
      'input:Lorem',
      'change:Lorem',
      'blur:Lorem',
      'focusout:Lorem',
    ]);
  });

  it('goes through the native value setter so a framework-tracked value is updated', async () => {
    const host = mount(`<input id="tracked" type="text">`);
    const input = el(host, '#tracked', HTMLInputElement);
    let shadowed = '';
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => shadowed,
      set: (next: string) => {
        shadowed = `own:${next}`;
      },
    });

    const write = fill();
    // The own setter must never have been used; restore the native accessor
    // before verification reads the value back.
    Reflect.deleteProperty(input, 'value');
    await write;

    expect(shadowed).toBe('');
    expect(input.value).toBe('Lorem');
  });

  it('types per key when the page ignores input events (key-driven mask)', async () => {
    const host = mount(`<input id="zip" type="text">`);
    const input = el(host, '#zip', HTMLInputElement);
    let model = '';
    input.addEventListener('input', () => {
      input.value = model;
    });
    input.addEventListener('keydown', (event) => {
      if (event.key.length === 1) {
        event.preventDefault();
        model += event.key;
        input.value = model;
      }
    });

    const [result] = await fill();

    expect(input.value).toBe('Lorem');
    expect(result).toMatchObject({ outcome: 'filled', reason: 'typed per key' });
  });

  it('accepts a value the page reformats when its digits are kept', async () => {
    const host = mount(`<input id="tel" type="tel">`);
    const input = el(host, '#tel', HTMLInputElement);
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '');
    });

    const [result] = await fillFields(document, () => '555-0100', first);

    expect(input.value).toBe('5550100');
    expect(result).toMatchObject({
      outcome: 'filled',
      value: '5550100',
      reason: 'page reformatted the value',
    });
  });

  it('reports a field as failed when the page rejects the value', async () => {
    const host = mount(`<input id="short" type="text">`);
    el(host, '#short', HTMLInputElement).addEventListener('input', (event) => {
      if (event.target instanceof HTMLInputElement) event.target.value = '';
    });

    expect(await fill()).toEqual([
      {
        key: 'short',
        label: '',
        value: 'Lorem',
        outcome: 'failed',
        driver: 'text',
        fieldType: 'generic',
        decidedBy: 'generic',
        reason: 'page kept ""',
      },
    ]);
  });

  it('overwrites an existing value', async () => {
    const host = mount(`<input id="name" value="old">`);
    await fill();
    expect(el(host, '#name', HTMLInputElement).value).toBe('Lorem');
  });
});

describe('fillFrame — checkbox, radio, select', () => {
  it('checks a checkbox by clicking only when it is unchecked', async () => {
    const host = mount(`
      <label><input id="a" type="checkbox"> Agree</label>
      <label><input id="b" type="checkbox" checked> News</label>
    `);
    let clicks = 0;
    el(host, '#b', HTMLInputElement).addEventListener('click', () => clicks++);

    const results = await fill();

    expect(el(host, '#a', HTMLInputElement).checked).toBe(true);
    expect(el(host, '#b', HTMLInputElement).checked).toBe(true);
    expect(clicks).toBe(0);
    expect(results.map((r) => [r.key, r.outcome, r.driver])).toEqual([
      ['a', 'filled', 'checkbox'],
      ['b', 'filled', 'checkbox'],
    ]);
  });

  it('treats a radio group as one field and reports a random pick as adjusted', async () => {
    const host = mount(`
      <form>
        <fieldset><legend>Gender</legend>
          <label><input type="radio" name="gender" value="m"> Male</label>
          <label><input type="radio" name="gender" value="f"> Female</label>
        </fieldset>
      </form>
    `);

    const results = await fill(() => 1);

    expect(el(host, '[value=f]', HTMLInputElement).checked).toBe(true);
    expect(results).toEqual([
      {
        key: 'gender',
        label: 'Gender',
        value: 'Female',
        outcome: 'adjusted',
        driver: 'radio',
        fieldType: 'gender',
        decidedBy: 'label',
        reason: 'no option matched the wanted value; picked one at random',
      },
    ]);
  });

  it('picks the radio whose label matches the wanted value', async () => {
    const host = mount(`
      <label><input type="radio" name="r" value="1"> Other</label>
      <label><input type="radio" name="r" value="2"> Lorem</label>
    `);

    const [result] = await fill();

    expect(el(host, '[value="2"]', HTMLInputElement).checked).toBe(true);
    expect(result).toMatchObject({ outcome: 'filled', value: 'Lorem' });
  });

  it('selects the option matching the wanted value, by label or value', async () => {
    const host = mount(`
      <label>Plan <select id="plan"><option value="">--</option><option value="b">Basic</option><option value="l">Lorem</option></select></label>
    `);
    const seen: string[] = [];
    const select = el(host, '#plan', HTMLSelectElement);
    for (const type of ['input', 'change']) select.addEventListener(type, () => seen.push(type));

    const [result] = await fill();

    expect(select.value).toBe('l');
    expect(seen).toEqual(['input', 'change']);
    expect(result).toEqual({
      key: 'plan',
      label: 'Plan',
      value: 'Lorem',
      outcome: 'filled',
      driver: 'select',
      fieldType: 'generic',
      decidedBy: 'generic',
    });
  });

  it('picks a random non-placeholder option when nothing matches', async () => {
    const host = mount(`
      <select id="s"><option value="">--</option><option value="x" disabled>X</option><option value="a">A</option><option value="b">B</option></select>
    `);

    const [result] = await fill(() => 1);

    expect(el(host, '#s', HTMLSelectElement).value).toBe('b');
    expect(result).toMatchObject({ outcome: 'adjusted', value: 'B' });
  });

  it('clears a multiple select, then selects exactly one option', async () => {
    const host = mount(`
      <select id="m" multiple><option value="a" selected>A</option><option value="b" selected>B</option><option value="c">C</option></select>
    `);

    const [result] = await fill(() => 2);

    const selected = Array.from(el(host, '#m', HTMLSelectElement).selectedOptions, (o) => o.value);
    expect(selected).toEqual(['c']);
    expect(result).toMatchObject({ outcome: 'adjusted', value: 'C' });
  });

  it('waits for a dependent select to load its options', async () => {
    const host = mount(`<select id="pref"><option value="">--</option></select>`);
    const select = el(host, '#pref', HTMLSelectElement);
    setTimeout(() => {
      select.add(new Option('Tokyo', 'tokyo'));
    }, 150);

    const [result] = await fill();

    expect(select.value).toBe('tokyo');
    expect(result).toMatchObject({ outcome: 'adjusted', value: 'Tokyo' });
  });
});

describe('fillFrame — skips', () => {
  it('skips and reports fields that must not be touched, and ignores buttons', async () => {
    const host = mount(`
      <input id="off" disabled>
      <input id="ro" readonly value="keep">
      <input id="aria" aria-disabled="true">
      <fieldset disabled><input id="inFieldset"></fieldset>
      <input id="gone" hidden>
      <input id="secret" type="hidden" value="csrf">
      <input type="submit" value="Go"><button>Go</button>
    `);

    const results = await fill();

    expect(results.map((r) => [r.key, r.outcome, r.reason])).toEqual([
      ['off', 'skipped', 'disabled'],
      ['ro', 'skipped', 'readonly'],
      ['aria', 'skipped', 'disabled'],
      ['inFieldset', 'skipped', 'disabled'],
      ['gone', 'skipped', 'invisible'],
      ['secret', 'skipped', 'hidden input'],
    ]);
    expect(el(host, '#ro', HTMLInputElement).value).toBe('keep');
    expect(el(host, '#secret', HTMLInputElement).value).toBe('csrf');
  });

  it('never submits the form', async () => {
    const host = mount(`<form id="f"><input name="a"><input type="checkbox" name="b"></form>`);
    let submits = 0;
    el(host, '#f', HTMLFormElement).addEventListener('submit', (event) => {
      event.preventDefault();
      submits++;
    });

    await fill();

    expect(submits).toBe(0);
  });

  it('gives every field a unique key', async () => {
    mount(`<input name="dup"><input name="dup"><input>`);
    const results = await fill();
    expect(results.map((r) => r.key)).toEqual(['dup', 'dup~2', '#2']);
  });
});

describe('fillFrame — from the person record', () => {
  const fillFromRecord = (pick = first) => fillFrame(document, { record: TEST_RECORD, pick });

  it('fills one consistent identity and reports each field type and deciding signal', async () => {
    const host = mount(`
      <form>
        <label>First name <input name="fn"></label>
        <label>Last name <input name="ln"></label>
        <input type="email" name="contact">
        <label>Confirm email <input name="email2"></label>
        <input name="username">
        <label>Password <input type="password" name="pw1"></label>
        <input name="zip" autocomplete="postal-code">
        <label>State <select name="st"><option value="">--</option><option value="NY">New York</option><option value="CA">California</option></select></label>
        <label>Birth year <select name="by"><option>1989</option><option>1990</option></select></label>
      </form>
    `);

    const results = await fillFromRecord();

    expect(
      results.map((r) => [r.key, r.fieldType, r.part, r.decidedBy, r.outcome, r.value]),
    ).toEqual([
      ['fn', 'givenName', undefined, 'label', 'filled', 'Jane'],
      ['ln', 'familyName', undefined, 'label', 'filled', 'Doe'],
      ['contact', 'email', undefined, 'type', 'filled', TEST_RECORD.email],
      ['email2', 'emailConfirm', undefined, 'label', 'filled', TEST_RECORD.email],
      ['username', 'username', undefined, 'name', 'filled', TEST_RECORD.username],
      ['pw1', 'password', undefined, 'type', 'filled', passwordFrom(TEST_RECORD.passwordSeed)],
      ['zip', 'zip', undefined, 'autocomplete', 'filled', '94107'],
      ['st', 'state', undefined, 'label', 'filled', 'California'],
      ['by', 'birthdate', 'year', 'label', 'filled', '1990'],
    ]);
    expect(el(host, '[name=st]', HTMLSelectElement).value).toBe('CA');
  });

  it('fills an unmatched field generically by input type and reports it generic', async () => {
    const host = mount(`
      <label>Favourite colour <input name="colour"></label>
      <label>Lucky number <input name="lucky" type="number" min="1" max="9"></label>
    `);

    const results = await fillFromRecord();

    expect(el(host, '[name=colour]', HTMLInputElement).value).toBe('Lorem ipsum');
    expect(el(host, '[name=lucky]', HTMLInputElement).value).toBe('9');
    expect(results).toEqual([
      {
        key: 'colour',
        label: 'Favourite colour',
        value: 'Lorem ipsum',
        outcome: 'generic',
        driver: 'text',
        fieldType: 'generic',
        decidedBy: 'generic',
        reason: 'no signal matched; filled by input type',
      },
      {
        key: 'lucky',
        label: 'Lucky number',
        value: '9',
        outcome: 'generic',
        driver: 'text',
        fieldType: 'generic',
        decidedBy: 'generic',
        reason: 'no signal matched; filled by input type',
      },
    ]);
  });

  it('fills a classified field generically when the record has no value for it', async () => {
    mount(`<label>Apartment <input name="apt"></label>`);
    const [result] = await fillFrame(document, { record: withoutBuilding(TEST_RECORD) });

    expect(result).toMatchObject({
      value: 'Lorem ipsum',
      outcome: 'generic',
      fieldType: 'building',
      decidedBy: 'label',
      reason: 'the record has no building; filled by input type',
    });
  });

  it('picks a random option for an unclassified select and reports it generic', async () => {
    const host = mount(
      `<label>Plan <select id="plan"><option>A</option><option>B</option></select></label>`,
    );

    const [result] = await fillFromRecord(() => 1);

    expect(el(host, '#plan', HTMLSelectElement).value).toBe('B');
    expect(result).toMatchObject({
      outcome: 'generic',
      fieldType: 'generic',
      reason: 'no signal matched; filled by input type',
    });
  });

  it('keeps a failed generic fill as failed', async () => {
    const host = mount(`<label>Favourite colour <input id="c"></label>`);
    el(host, '#c', HTMLInputElement).addEventListener('input', (event) => {
      if (event.target instanceof HTMLInputElement) event.target.value = '';
    });

    const [result] = await fillFromRecord();

    expect(result).toMatchObject({ outcome: 'failed', fieldType: 'generic' });
  });

  it('reports classification on skipped fields too', async () => {
    mount(`<label>Email <input name="e" disabled></label>`);

    const [result] = await fillFromRecord();

    expect(result).toMatchObject({ outcome: 'skipped', fieldType: 'email', decidedBy: 'label' });
  });
});

describe('classifyFrame', () => {
  it('lists the type of every field a fill would touch, skipped fields left out', () => {
    mount(`
      <form>
        <label>メールアドレス <input name="email" type="email"></label>
        <label>セイ <input name="kana_sei"></label>
        <label>都道府県 <input name="pref" disabled></label>
        <input type="hidden" name="csrf" value="x">
        <label>好きな色 <input name="iro"></label>
      </form>
    `);
    expect(classifyFrame(document)).toEqual([
      { fieldType: 'email' },
      { fieldType: 'kanaFamily' },
      { fieldType: 'generic' },
    ]);
  });
});

describe('fillFrame — JA record', () => {
  it('fills readings, the JA address and Japanese stand-in text', async () => {
    const host = mount(`
      <form>
        <label>姓 <input name="sei"></label>
        <label>フリガナ（ひらがな） <input name="furigana"></label>
        <label>住所 <input name="address1"></label>
        <label>好きな色 <input name="iro"></label>
      </form>
    `);

    const results = await fillFrame(document, { record: TEST_JA_RECORD });

    expect(el(host, '[name=sei]', HTMLInputElement).value).toBe('佐藤');
    expect(el(host, '[name=furigana]', HTMLInputElement).value).toBe('さとう　ゆうた');
    // No sibling holds the prefecture, city or building, so 住所 holds them all.
    expect(el(host, '[name=address1]', HTMLInputElement).value).toBe(
      '東京都千代田区丸の内1丁目2-3\u3000サンハイツ 203',
    );
    expect(el(host, '[name=iro]', HTMLInputElement).value).toBe('テスト');
    expect(results.map((r) => [r.fieldType, r.outcome])).toEqual([
      ['familyName', 'filled'],
      ['kanaFull', 'filled'],
      ['street', 'filled'],
      ['generic', 'generic'],
    ]);
  });
});

describe('fillFrame — format hints and constraints', () => {
  const fillJa = (options?: { safePhones: boolean }) =>
    fillFrame(document, { record: TEST_JA_RECORD, pick: first, format: options });
  const row = (results: Awaited<ReturnType<typeof fillJa>>, key: string) =>
    results.find((r) => r.key === key);

  it('renders kana by the label: ふりがな → hiragana, 半角カナ → half-width', async () => {
    mount(`
      <form>
        <label>ふりがな <input name="furi"></label>
        <label>フリガナ <input name="kana"></label>
        <label>お名前（半角カナ） <input name="half"></label>
        <label>フリガナ <input name="probe" pattern="[ぁ-ん&#x3000;]+"></label>
      </form>
    `);
    const results = await fillJa();
    expect(results.map((r) => [r.key, r.fieldType, r.outcome, r.value])).toEqual([
      ['furi', 'kanaFull', 'filled', 'さとう\u3000ゆうた'],
      ['kana', 'kanaFull', 'filled', 'サトウ\u3000ユウタ'],
      ['half', 'kanaFull', 'filled', 'ｻﾄｳ ﾕｳﾀ'],
      ['probe', 'kanaFull', 'filled', 'さとう\u3000ゆうた'],
    ]);
  });

  it('reads maxlength, min/max and pattern from the DOM', async () => {
    const host = mount(`
      <form>
        <label>電話番号 <input name="tel" type="tel" maxlength="11"></label>
        <label>郵便番号 <input name="zip" pattern="\\d{7}"></label>
        <label>住所 <input name="addr" maxlength="5"></label>
        <label>年齢 <input name="age" type="number" min="40"></label>
        <label>ユーザー名 <input name="username" pattern="[A-Z]+"></label>
      </form>
    `);
    const results = await fillJa();
    expect(el(host, '[name=tel]', HTMLInputElement).value).toBe('09012345678');
    expect(row(results, 'tel')).toMatchObject({ outcome: 'filled', value: '09012345678' });
    expect(row(results, 'zip')).toMatchObject({ outcome: 'filled', value: '1000005' });
    expect(row(results, 'addr')).toMatchObject({
      outcome: 'adjusted',
      value: '東京都千代',
      reason: 'truncated to maxlength 5',
    });
    expect(row(results, 'age')).toMatchObject({
      outcome: 'adjusted',
      value: '40',
      reason: 'clamped to min 40',
    });
    expect(row(results, 'username')).toMatchObject({
      outcome: 'invalid',
      value: TEST_JA_RECORD.username,
    });
  });

  it('gives the confirm field the password field got, whatever its own constraints', async () => {
    mount(`
      <form>
        <label>Password <input type="password" name="pw" maxlength="8"></label>
        <label>Confirm password <input type="password" name="pw2"></label>
      </form>
    `);
    const results = await fillJa();
    const password = row(results, 'pw')?.value;
    expect(password).toHaveLength(8);
    expect(row(results, 'pw2')).toMatchObject({
      outcome: 'filled',
      value: password,
    });
  });

  it('reports a field the page marks invalid, without retrying', async () => {
    const host = mount(`<label>メールアドレス <input name="mail"></label>`);
    const input = el(host, '[name=mail]', HTMLInputElement);
    input.addEventListener('change', () => {
      input.setAttribute('aria-invalid', 'true');
    });
    const results = await fillJa();
    expect(results[0]).toMatchObject({
      outcome: 'invalid',
      value: TEST_JA_RECORD.email,
      reason: 'page marked the value invalid',
    });
  });

  it('reports a generic value that misses the pattern as invalid', async () => {
    mount(`<label>Favourite colour <input name="colour" pattern="\\d+" minlength="5"></label>`);
    const results = await fillFrame(document, { record: TEST_RECORD, pick: first });
    expect(results[0]).toMatchObject({
      outcome: 'invalid',
      value: 'Lorem ipsum',
      reason: 'no signal matched; filled by input type; value does not match the pattern',
    });
  });

  it('switches JA phones to the safe ranges when the setting is on', async () => {
    mount(`<label>携帯電話 <input name="tel" type="tel"></label>`);
    const results = await fillJa({ safePhones: true });
    expect(results[0]?.value).toBe('090-0000-5678');
  });
});
