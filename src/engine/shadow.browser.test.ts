import { afterEach, describe, expect, it } from 'vitest';
import { TEST_RECORD } from '../shared/test-record';
import { detectFields } from './detect';
import { fillFrame } from './fill-frame';
import { revealField } from './reveal';
import { deepActiveElement, resolveScope } from './scope';
import { first, mount } from './test-support';
import { deepElements, openShadowRoot, useShadowRoots } from './walk';

/** Closed roots this test attached, so the injected getter can reach them as the extension's does. */
const closedRoots = new WeakMap<Element, ShadowRoot>();

function attach(host: Element, mode: ShadowRootMode, html: string): ShadowRoot {
  const shadow = host.attachShadow({ mode });
  shadow.innerHTML = html;
  if (mode === 'closed') closedRoots.set(host, shadow);
  return shadow;
}

/** What `chrome.dom.openOrClosedShadowRoot` does in the extension. */
function openOrClosed(el: Element): ShadowRoot | null {
  return el.shadowRoot ?? closedRoots.get(el) ?? null;
}

function hostIn(root: ParentNode, id: string): HTMLElement {
  const host = root.querySelector(`#${id}`);
  if (!(host instanceof HTMLElement)) throw new Error(`no host #${id}`);
  return host;
}

afterEach(() => {
  useShadowRoots(openShadowRoot);
  document.body.replaceChildren();
});

describe('deepElements', () => {
  it('lists shadow content right after its host, before the light content that follows', () => {
    const page = mount('<p id="a"></p><div id="host"><i id="slotted"></i></div><p id="z"></p>');
    attach(hostIn(page, 'host'), 'open', '<b id="inner"></b>');
    const ids = deepElements(page)
      .map((el) => el.id)
      .filter(Boolean);
    expect(ids).toEqual(['a', 'host', 'inner', 'slotted', 'z']);
  });

  it('reaches closed roots only through the injected getter', () => {
    const page = mount('<div id="host"></div>');
    attach(hostIn(page, 'host'), 'closed', '<b id="inner"></b>');
    expect(deepElements(page).some((el) => el.id === 'inner')).toBe(false);
    useShadowRoots(openOrClosed);
    expect(deepElements(page).some((el) => el.id === 'inner')).toBe(true);
  });
});

describe('fields in shadow roots', () => {
  function mountShadowForm(): HTMLElement {
    const page = mount(`
      <label>First name <input id="firstName"></label>
      <div id="open-host"></div>
      <div id="closed-host"></div>
      <label>Company <input id="company"></label>
    `);
    const open = attach(
      hostIn(page, 'open-host'),
      'open',
      '<label>Last name <input id="lastName"></label><div id="nested-host"></div>',
    );
    attach(
      hostIn(open, 'nested-host'),
      'closed',
      '<label>Email <input id="email" type="email"></label>',
    );
    attach(
      hostIn(page, 'closed-host'),
      'closed',
      '<label>Phone <input id="phone" type="tel"></label>',
    );
    return page;
  }

  it('fills open, closed and nested roots in page order from one record', async () => {
    mountShadowForm();
    useShadowRoots(openOrClosed);
    const fields = await fillFrame(document, { record: TEST_RECORD, pick: first });
    expect(fields.map((f) => [f.key, f.fieldType, f.outcome])).toEqual([
      ['firstName', 'givenName', 'filled'],
      ['lastName', 'familyName', 'filled'],
      ['email', 'email', 'filled'],
      ['phone', 'phone', 'filled'],
      ['company', 'company', 'filled'],
    ]);
  });

  it('dispatches composed events a listener outside the root hears', async () => {
    const page = mountShadowForm();
    useShadowRoots(openOrClosed);
    const heard: string[] = [];
    page.addEventListener('input', (event) => {
      // Retargeted to the host: the event crossed the shadow boundary.
      if (event.target instanceof HTMLElement) heard.push(event.target.id);
    });
    await fillFrame(document, { record: TEST_RECORD, pick: first });
    expect(heard).toEqual(['firstName', 'open-host', 'open-host', 'closed-host', 'company']);
  });

  it('leaves closed roots alone with the default getter', () => {
    mountShadowForm();
    expect(detectFields(document).map((f) => f.key)).toEqual(['firstName', 'lastName', 'company']);
  });

  it('follows focus into a closed root for a field fill', async () => {
    const page = mountShadowForm();
    useShadowRoots(openOrClosed);
    const phone = closedRoots.get(hostIn(page, 'closed-host'))?.querySelector('input');
    phone?.focus();
    expect(deepActiveElement(document)).toBe(phone);
    const { root, inScope } = resolveScope(document, 'field');
    const fields = await fillFrame(root, { record: TEST_RECORD, pick: first, inScope });
    expect(fields.map((f) => f.key)).toEqual(['phone']);
  });

  it('reveals a field inside a closed root', () => {
    mountShadowForm();
    useShadowRoots(openOrClosed);
    expect(revealField(document, 'email')).toBe(true);
  });
});
