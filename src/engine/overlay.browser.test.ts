import { afterEach, describe, expect, it } from 'vitest';
import { sleep } from './dom';
import { showOutlines } from './overlay';
import { el, mount } from './test-support';

afterEach(() => {
  document.querySelectorAll('fake-filler-overlay').forEach((host) => {
    host.remove();
  });
  document.body.replaceChildren();
});

const FAST = { fadeMs: 20 };

function fields(): { a: HTMLElement; b: HTMLElement; c: HTMLElement; d: HTMLElement } {
  const host = mount('<input id="a"><input id="b"><input id="c"><input id="d">');
  return {
    a: el(host, '#a', HTMLInputElement),
    b: el(host, '#b', HTMLInputElement),
    c: el(host, '#c', HTMLInputElement),
    d: el(host, '#d', HTMLInputElement),
  };
}

describe('showOutlines', () => {
  it('draws one outline per filled, generic or failed field in a closed shadow root', () => {
    const { a, b, c, d } = fields();
    const overlay = showOutlines(
      document,
      [
        { el: a, outcome: 'filled' },
        { el: b, outcome: 'generic' },
        { el: c, outcome: 'failed' },
        { el: d, outcome: 'skipped' },
      ],
      FAST,
    );
    expect(overlay.colors()).toEqual(['green', 'amber', 'red']);
    expect(overlay.host.shadowRoot).toBeNull();
    expect(overlay.host.isConnected).toBe(true);
  });

  it('fades the good outlines and keeps failed and generic ones', async () => {
    const { a, b, c } = fields();
    const overlay = showOutlines(
      document,
      [
        { el: a, outcome: 'filled' },
        { el: b, outcome: 'generic' },
        { el: c, outcome: 'failed' },
      ],
      FAST,
    );
    await sleep(FAST.fadeMs * 4);
    expect(overlay.colors()).toEqual(['amber', 'red']);
  });

  it('removes everything on the next click', () => {
    const { a, b } = fields();
    const overlay = showOutlines(document, [{ el: a, outcome: 'failed' }], FAST);
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    expect(overlay.colors()).toEqual([]);
    expect(overlay.host.isConnected).toBe(false);
  });

  it('removes everything on Esc', () => {
    const { a } = fields();
    const overlay = showOutlines(document, [{ el: a, outcome: 'generic' }], FAST);
    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(overlay.host.isConnected).toBe(false);
  });

  it('replaces the outlines of an earlier fill', () => {
    const { a, b } = fields();
    const first = showOutlines(document, [{ el: a, outcome: 'failed' }], FAST);
    const second = showOutlines(document, [{ el: b, outcome: 'failed' }], FAST);
    expect(first.host.isConnected).toBe(false);
    expect(second.colors()).toEqual(['red']);
    expect(document.querySelectorAll('fake-filler-overlay')).toHaveLength(1);
  });

  it('removes itself once every outline has faded', async () => {
    const { a } = fields();
    const overlay = showOutlines(document, [{ el: a, outcome: 'adjusted' }], FAST);
    await sleep(FAST.fadeMs * 4);
    expect(overlay.host.isConnected).toBe(false);
  });
});
