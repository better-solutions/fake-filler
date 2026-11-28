import { afterEach, describe, expect, it } from 'vitest';
import { fillFrame } from './fill-frame';

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

function input(host: HTMLElement, selector: string): HTMLInputElement {
  const el = host.querySelector(selector);
  if (!(el instanceof HTMLInputElement)) throw new Error(`no input ${selector}`);
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('fillFrame', () => {
  it('writes the value into every text input and reports each one as filled', () => {
    const host = mount(`
      <form>
        <label for="first">First name</label><input id="first" type="text">
        <label>Nickname <input name="nick"></label>
        <input type="text">
      </form>
    `);

    const results = fillFrame(document, 'Lorem');

    expect(input(host, '#first').value).toBe('Lorem');
    expect(input(host, '[name=nick]').value).toBe('Lorem');
    expect(results).toEqual([
      { key: 'first', label: 'First name', value: 'Lorem', outcome: 'filled' },
      { key: 'nick', label: 'Nickname', value: 'Lorem', outcome: 'filled' },
      { key: '#2', label: '', value: 'Lorem', outcome: 'filled' },
    ]);
  });

  it('fires the events a framework listens for, in user order', () => {
    const host = mount(`<input id="name" type="text">`);
    const el = input(host, '#name');
    const seen: string[] = [];
    for (const type of ['focus', 'input', 'change', 'blur']) {
      el.addEventListener(type, () => seen.push(`${type}:${el.value}`));
    }

    fillFrame(document, 'Lorem');

    expect(seen).toEqual(['focus:', 'input:Lorem', 'change:Lorem', 'blur:Lorem']);
  });

  it('goes through the native value setter so a framework-tracked value is updated', () => {
    const host = mount(`<input id="tracked" type="text">`);
    const el = input(host, '#tracked');
    let shadowed = '';
    Object.defineProperty(el, 'value', {
      configurable: true,
      get: () => shadowed,
      set: (next: string) => {
        shadowed = `own:${next}`;
      },
    });

    fillFrame(document, 'Lorem');

    expect(shadowed).toBe('');
    Reflect.deleteProperty(el, 'value');
    expect(el.value).toBe('Lorem');
  });

  it('leaves non-text, disabled and read-only controls alone', () => {
    const host = mount(`
      <input id="box" type="checkbox">
      <input id="mail" type="email">
      <input id="off" type="text" disabled>
      <input id="ro" type="text" readonly>
      <textarea id="notes"></textarea>
    `);

    const results = fillFrame(document, 'Lorem');

    expect(results).toEqual([]);
    expect(input(host, '#mail').value).toBe('');
    expect(input(host, '#off').value).toBe('');
    expect(input(host, '#ro').value).toBe('');
  });

  it('reports a field as failed when the page rejects the value', () => {
    const host = mount(`<input id="short" type="text">`);
    input(host, '#short').addEventListener('input', (event) => {
      if (event.target instanceof HTMLInputElement) event.target.value = '';
    });

    expect(fillFrame(document, 'Lorem')).toEqual([
      { key: 'short', label: '', value: 'Lorem', outcome: 'failed' },
    ]);
  });
});
