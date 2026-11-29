import { afterEach, describe, expect, it } from 'vitest';
import { TEST_RECORD } from '../shared/test-record';
import { fillFrame } from './fill-frame';
import { deepActiveElement, NO_FIELD_NOTE, NO_FORM_NOTE, resolveScope } from './scope';
import { el, first, mount } from './test-support';

afterEach(() => {
  document.body.replaceChildren();
});

const TWO_FORMS = `
  <form id="a"><label>Email <input id="a-email" type="email"></label>
    <label>Company <input id="a-company"></label></form>
  <form id="b"><label>Email <input id="b-email" type="email"></label></form>
  <label>Loose <input id="loose"></label>
`;

async function fillScoped(scope: 'page' | 'form' | 'field'): Promise<{
  keys: string[];
  note: string | undefined;
}> {
  const { root, inScope, note } = resolveScope(document, scope);
  const fields = await fillFrame(root, { record: TEST_RECORD, pick: first, inScope });
  return { keys: fields.map((f) => f.key), note };
}

describe('deepActiveElement', () => {
  it('follows focus into open shadow roots', () => {
    const host = mount('<div id="host"></div>');
    const shadow = el(host, '#host', HTMLDivElement).attachShadow({ mode: 'open' });
    shadow.innerHTML = '<input id="inner">';
    const inner = shadow.querySelector('input');
    inner?.focus();
    expect(deepActiveElement(document)).toBe(inner);
  });

  it('is undefined when nothing is focused', () => {
    mount('<input>');
    expect(deepActiveElement(document)).toBeUndefined();
  });
});

describe('resolveScope', () => {
  it('fills the whole page for a page fill', async () => {
    mount(TWO_FORMS);
    expect(await fillScoped('page')).toEqual({
      keys: ['a-email', 'a-company', 'b-email', 'loose'],
      note: undefined,
    });
  });

  it('fills only the form around the focused field', async () => {
    const host = mount(TWO_FORMS);
    el(host, '#a-company', HTMLInputElement).focus();
    expect(await fillScoped('form')).toEqual({ keys: ['a-email', 'a-company'], note: undefined });
    expect(el(host, '#b-email', HTMLInputElement).value).toBe('');
  });

  it('includes a control joined to the form from outside with form="id"', async () => {
    const host = mount(`${TWO_FORMS}<label>Phone <input id="joined" type="tel" form="b"></label>`);
    el(host, '#b-email', HTMLInputElement).focus();
    expect((await fillScoped('form')).keys).toEqual(['b-email', 'joined']);
  });

  it('finds the form around a shadow host', async () => {
    const host = mount(
      '<form><label>Company <input id="sibling"></label><div id="host"></div></form><input id="outside">',
    );
    const shadow = el(host, '#host', HTMLDivElement).attachShadow({ mode: 'open' });
    shadow.innerHTML = '<label>Email <input id="inner" type="email"></label>';
    shadow.querySelector('input')?.focus();
    // The field in the host's shadow root belongs to the form around the host.
    expect(await fillScoped('form')).toEqual({ keys: ['sibling', 'inner'], note: undefined });
    expect(el(host, '#outside', HTMLInputElement).value).toBe('');
  });

  it('fills a form that lives inside a shadow root', async () => {
    const host = mount('<div id="host"></div><input id="outside">');
    const shadow = el(host, '#host', HTMLDivElement).attachShadow({ mode: 'open' });
    shadow.innerHTML = '<form><label>Email <input id="inner" type="email"></label></form>';
    const inner = el(shadow, '#inner', HTMLInputElement);
    inner.focus();
    expect(await fillScoped('form')).toEqual({ keys: ['inner'], note: undefined });
    expect(inner.value).toBe(TEST_RECORD.email);
  });

  it('fills a focused field inside a shadow root', async () => {
    const host = mount('<div id="host"></div><input id="outside">');
    const shadow = el(host, '#host', HTMLDivElement).attachShadow({ mode: 'open' });
    shadow.innerHTML = '<label>Email <input id="inner" type="email"></label>';
    const inner = el(shadow, '#inner', HTMLInputElement);
    inner.focus();
    expect(await fillScoped('field')).toEqual({ keys: ['inner'], note: undefined });
    expect(inner.value).toBe(TEST_RECORD.email);
    expect(el(host, '#outside', HTMLInputElement).value).toBe('');
  });

  it('falls back to the page when no form is around the focus, and says so', async () => {
    const host = mount(TWO_FORMS);
    el(host, '#loose', HTMLInputElement).focus();
    expect(await fillScoped('form')).toEqual({
      keys: ['a-email', 'a-company', 'b-email', 'loose'],
      note: NO_FORM_NOTE,
    });
  });

  it('fills only the focused field', async () => {
    const host = mount(TWO_FORMS);
    el(host, '#b-email', HTMLInputElement).focus();
    expect(await fillScoped('field')).toEqual({ keys: ['b-email'], note: undefined });
    expect(el(host, '#b-email', HTMLInputElement).value).toBe(TEST_RECORD.email);
    expect(el(host, '#a-email', HTMLInputElement).value).toBe('');
  });

  it('fills the whole radio group when one of its radios is focused', async () => {
    const host = mount(`
      <fieldset><legend>Gender</legend>
        <label><input type="radio" name="sex" value="male"> Male</label>
        <label><input type="radio" name="sex" value="female"> Female</label>
      </fieldset><input id="other">
    `);
    el(host, 'input[value="female"]', HTMLInputElement).focus();
    expect((await fillScoped('field')).keys).toEqual(['sex']);
  });

  it('fills nothing for a field fill with no field focused', async () => {
    mount(TWO_FORMS);
    expect(await fillScoped('field')).toEqual({ keys: [], note: NO_FIELD_NOTE });
  });

  it('fills nothing when the focused element is not a field', async () => {
    const host = mount(`${TWO_FORMS}<button id="btn">Go</button>`);
    el(host, '#btn', HTMLButtonElement).focus();
    expect(await fillScoped('field')).toEqual({ keys: [], note: NO_FIELD_NOTE });
  });
});
