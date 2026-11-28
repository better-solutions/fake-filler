import { afterEach, describe, expect, it } from 'vitest';
import { fillFrame } from './fill-frame';
import { mount, el, first } from './test-support';

afterEach(() => {
  document.body.replaceChildren();
});

const fill = (pick = first) => fillFrame(document, { text: 'Lorem', pick });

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
      { key: 'first', label: 'First name', value: 'Lorem', outcome: 'filled', driver: 'text' },
      { key: 'nick', label: 'Nickname', value: 'Lorem', outcome: 'filled', driver: 'text' },
      { key: 'bio', label: 'Bio', value: 'Lorem', outcome: 'filled', driver: 'text' },
    ]);
  });

  it('gives typed inputs a value their type accepts', async () => {
    const host = mount(`
      <input name="mail" type="email">
      <input name="age" type="number" min="18" max="30">
      <input name="born" type="date">
      <input name="phone" type="tel">
    `);

    await fill();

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

    const [result] = await fill();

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

  it('treats a radio group as one field and flags a random pick as generic', async () => {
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
        outcome: 'generic',
        driver: 'radio',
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
    });
  });

  it('picks a random non-placeholder option when nothing matches', async () => {
    const host = mount(`
      <select id="s"><option value="">--</option><option value="x" disabled>X</option><option value="a">A</option><option value="b">B</option></select>
    `);

    const [result] = await fill(() => 1);

    expect(el(host, '#s', HTMLSelectElement).value).toBe('b');
    expect(result).toMatchObject({ outcome: 'generic', value: 'B' });
  });

  it('clears a multiple select, then selects exactly one option', async () => {
    const host = mount(`
      <select id="m" multiple><option value="a" selected>A</option><option value="b" selected>B</option><option value="c">C</option></select>
    `);

    const [result] = await fill(() => 2);

    const selected = Array.from(el(host, '#m', HTMLSelectElement).selectedOptions, (o) => o.value);
    expect(selected).toEqual(['c']);
    expect(result).toMatchObject({ outcome: 'generic', value: 'C' });
  });

  it('waits for a dependent select to load its options', async () => {
    const host = mount(`<select id="pref"><option value="">--</option></select>`);
    const select = el(host, '#pref', HTMLSelectElement);
    setTimeout(() => {
      select.add(new Option('Tokyo', 'tokyo'));
    }, 150);

    const [result] = await fill();

    expect(select.value).toBe('tokyo');
    expect(result).toMatchObject({ outcome: 'generic', value: 'Tokyo' });
  });
});

describe('fillFrame — skips', () => {
  it('skips and reports fields that must not be touched, and ignores buttons', async () => {
    const host = mount(`
      <input id="off" disabled>
      <input id="ro" readonly value="keep">
      <input id="aria" aria-disabled="true">
      <fieldset disabled><input id="inFieldset"></fieldset>
      <input id="gone" style="display:none">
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
