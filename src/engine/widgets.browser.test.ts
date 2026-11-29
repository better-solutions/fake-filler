import { afterEach, describe, expect, it } from 'vitest';
import { mountAriaCombobox } from '../../fixtures/widgets/aria-combobox';
import { fillFields } from './fill-frame';
import { NO_MATCH_REASON } from './outcome';
import { el, first, mount } from './test-support';
import { VIRTUAL_REASON } from './widgets/listbox';

afterEach(() => {
  document.body.replaceChildren();
});

const PLANS = ['Basic', 'Pro', 'Enterprise'];

describe('generic ARIA combobox driver', () => {
  it('opens the popup through aria-controls and clicks the matching option', async () => {
    let value: readonly string[] = [];
    mountAriaCombobox(mount(''), { id: 'plan', label: 'Plan', items: PLANS }, (v) => (value = v));

    const results = await fillFields(document, () => 'Pro', first);

    expect(value).toEqual(['Pro']);
    expect(results).toEqual([
      {
        key: 'plan',
        label: 'Plan',
        value: 'Pro',
        outcome: 'filled',
        driver: 'generic-aria',
        fieldType: 'generic',
        decidedBy: 'generic',
      },
    ]);
    expect(document.querySelector('[role=listbox]')).toBeNull();
  });

  it('picks a random option, reported adjusted, when nothing matches', async () => {
    let value: readonly string[] = [];
    mountAriaCombobox(mount(''), { id: 'plan', label: 'Plan', items: PLANS }, (v) => (value = v));

    const [result] = await fillFields(
      document,
      () => 'Lorem',
      () => 2,
    );

    expect(value).toEqual(['Enterprise']);
    expect(result).toMatchObject({ outcome: 'adjusted', value: 'Enterprise' });
  });

  it('clears a multi-select and leaves exactly one option, popup closed', async () => {
    let value: readonly string[] = [];
    mountAriaCombobox(
      mount(''),
      { id: 'tags', label: 'Tags', items: PLANS, multiple: true, initial: ['Basic', 'Enterprise'] },
      (v) => (value = v),
    );

    const [result] = await fillFields(document, () => 'Pro', first);

    expect(value).toEqual(['Pro']);
    expect(result).toMatchObject({ outcome: 'filled', driver: 'generic-aria' });
    expect(document.querySelector('[role=listbox]')).toBeNull();
  });

  it('reports failure when no options ever appear', async () => {
    mount(`<div role="combobox" id="dead" aria-label="Dead" tabindex="0"></div>`);

    const [result] = await fillFields(document, () => 'Pro', first);

    expect(result).toMatchObject({ outcome: 'failed', reason: 'no options appeared' });
  });

  it('skips disabled comboboxes and reports unsupported widgets', async () => {
    mount(`
      <div role="combobox" id="off" aria-disabled="true"></div>
      <div role="slider" id="volume" aria-label="Volume" aria-valuenow="3"></div>
      <label>CV <input type="file" name="cv"></label>
    `);

    const results = await fillFields(document, () => 'Pro', first);

    expect(results.map((r) => [r.key, r.outcome, r.driver, r.reason])).toEqual([
      ['off', 'skipped', 'generic-aria', 'disabled'],
      ['volume', 'skipped', 'slider', 'unsupported widget: slider'],
      ['cv', 'skipped', 'upload', 'unsupported widget: upload'],
    ]);
  });
});

describe('adapter fallback chain', () => {
  // An `.el-select` root claims the Element Plus adapter, but its popup has
  // only ARIA options (no `.el-select-dropdown__item` rows), so the adapter
  // finds nothing to click.
  it('falls back to the generic driver once when the adapter fails', async () => {
    let value: readonly string[] = [];
    const root = mount('<div class="el-select"></div>').firstElementChild;
    if (!(root instanceof HTMLElement)) throw new Error('no root');
    mountAriaCombobox(root, { id: 'plan', label: 'Plan', items: PLANS }, (v) => (value = v));

    const [result] = await fillFields(document, () => 'Pro', first);

    expect(value).toEqual(['Pro']);
    expect(result).toMatchObject({
      outcome: 'filled',
      driver: 'generic-aria',
      reason: 'element-select failed (no options appeared)',
    });
  }, 15_000);

  it('reports adapter → generic failure and closes the popup with Escape', async () => {
    const root = mount(
      '<div class="el-select"><div role="combobox" id="dead" tabindex="0"></div></div>',
    );
    const box = el(root, '#dead', HTMLElement);
    const keys: string[] = [];
    box.addEventListener('keydown', (event) => keys.push(event.key));

    const [result] = await fillFields(document, () => 'Pro', first);

    expect(result).toMatchObject({
      outcome: 'failed',
      driver: 'element-select',
      reason: 'failed: element-select → generic (no options appeared)',
    });
    expect(keys.at(-1)).toBe('Escape');
  }, 15_000);
});

describe('virtualized lists', () => {
  const PREFS = Array.from({ length: 50 }, (_, i) => `Pref ${String(i + 1)}`);

  it('types the wanted value into a searchable list and clicks the match', async () => {
    let value: readonly string[] = [];
    mountAriaCombobox(
      mount(''),
      { id: 'pref', label: 'Prefecture', items: PREFS, rendered: 8, searchable: true },
      (v) => (value = v),
    );

    const [result] = await fillFields(document, () => 'Pref 42', first);

    expect(value).toEqual(['Pref 42']);
    expect(result).toMatchObject({ outcome: 'filled', value: 'Pref 42', driver: 'generic-aria' });
  });

  it('picks a rendered row of an unsearchable list, reported inconsistent with record', async () => {
    let value: readonly string[] = [];
    mountAriaCombobox(
      mount(''),
      { id: 'pref', label: 'Prefecture', items: PREFS, rendered: 8 },
      (v) => (value = v),
    );

    const [result] = await fillFields(
      document,
      () => 'Pref 42',
      () => 3,
    );

    expect(value).toEqual(['Pref 4']);
    expect(result).toMatchObject({
      outcome: 'adjusted',
      value: 'Pref 4',
      reason: VIRTUAL_REASON,
    });
  });

  it('still takes the wanted value when the window renders it', async () => {
    mountAriaCombobox(
      mount(''),
      { id: 'pref', label: 'Prefecture', items: PREFS, rendered: 8 },
      () => undefined,
    );

    const [result] = await fillFields(document, () => 'Pref 7', first);

    expect(result).toMatchObject({ outcome: 'filled', value: 'Pref 7' });
  });

  it('keeps the plain random-pick reason for a short, fully rendered list', async () => {
    mountAriaCombobox(mount(''), { id: 'plan', label: 'Plan', items: PLANS }, () => undefined);

    const [result] = await fillFields(document, () => 'Lorem', first);

    expect(result).toMatchObject({ outcome: 'adjusted', reason: NO_MATCH_REASON });
  });
});
