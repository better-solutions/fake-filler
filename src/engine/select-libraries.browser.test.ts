import { afterEach, describe, expect, it } from 'vitest';
import { mountReactSelect } from '../../fixtures/libraries/react-select';
import { mountSelectLibraries } from '../../fixtures/libraries/select-libraries';
import { fillFields } from './fill-frame';
import { first } from './test-support';

let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
  document.body.replaceChildren();
});

function container(): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  return host;
}

async function state(id: string): Promise<unknown> {
  await new Promise((resolve) => setTimeout(resolve, 50));
  return JSON.parse(document.getElementById(id)?.textContent ?? 'null');
}

describe('Select2, Tom Select, Choices.js', () => {
  it('writes the original <select> and the library shows and holds the pick', async () => {
    unmount = await mountSelectLibraries(container());

    const results = await fillFields(document, () => 'Pro', first);

    expect(await state('select-libraries-state')).toEqual({
      s2Plan: 'pro',
      s2Tags: ['pro'],
      tsPlan: 'pro',
      tsTags: ['pro'],
      chPlan: 'pro',
      chTags: ['pro'],
    });
    expect(results.map((r) => [r.key, r.label, r.driver, r.outcome, r.value])).toEqual([
      ['s2Plan', 'Select2 plan', 'select2', 'filled', 'Pro'],
      ['s2Tags', 'Select2 tags', 'select2', 'filled', 'Pro'],
      ['tsPlan', 'Tom Select plan', 'tom-select', 'filled', 'Pro'],
      ['tsTags', 'Tom Select tags', 'tom-select', 'filled', 'Pro'],
      ['chPlan', 'Choices plan', 'choices', 'filled', 'Pro'],
      ['chTags', 'Choices tags', 'choices', 'filled', 'Pro'],
    ]);
  }, 30_000);

  it('matches the record against option values too, else picks one reported adjusted', async () => {
    unmount = await mountSelectLibraries(container());

    const byValue = await fillFields(document, () => 'ent', first);
    expect(byValue.map((r) => r.value)).toEqual(Array(6).fill('Enterprise'));

    const random = await fillFields(
      document,
      () => 'Lorem',
      () => 0,
    );
    // Tom Select reorders the original's options, so "the first" differs per library.
    expect(random.map((r) => r.outcome)).toEqual(Array(6).fill('adjusted'));
    const values = Object.fromEntries(random.map((r) => [r.key, r.value.toLowerCase()]));
    expect(await state('select-libraries-state')).toEqual({
      s2Plan: values.s2Plan,
      s2Tags: [values.s2Tags],
      tsPlan: values.tsPlan,
      tsTags: [values.tsTags],
      chPlan: values.chPlan,
      chTags: [values.chTags],
    });
  }, 30_000);
});

describe('react-select (generic ARIA driver)', () => {
  it('fills single and multi selects through the generic combobox path', async () => {
    unmount = mountReactSelect(container());

    const results = await fillFields(document, () => 'Pro', first);

    expect(await state('react-select-state')).toMatchObject({ plan: 'pro', tags: ['pro'] });
    const fields = results.filter((r) => r.reason !== 'hidden input');
    expect(fields.map((r) => [r.key, r.label, r.driver, r.outcome, r.value])).toEqual([
      ['rsPlan', 'react-select plan', 'generic-aria', 'filled', 'Pro'],
      ['rsTags', 'react-select tags', 'generic-aria', 'filled', 'Pro'],
      ['rsPref', 'react-select prefecture', 'generic-aria', 'adjusted', '北海道'],
    ]);
  }, 30_000);

  it('types into a searchable select to reach an option far down the menu', async () => {
    unmount = mountReactSelect(container());

    await fillFields(document, () => '沖縄県', first);

    expect(await state('react-select-state')).toMatchObject({ pref: '沖縄県' });
  }, 30_000);
});
