import { afterEach, describe, expect, it } from 'vitest';
import { mountReactWidgets } from '../../fixtures/libraries/react-widgets';
import { mountVueWidgets } from '../../fixtures/libraries/vue-widgets';
import { fillFrame } from './fill-frame';
import type { FieldResult } from '../shared/report';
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
  await new Promise((resolve) => setTimeout(resolve, 0));
  return JSON.parse(document.getElementById(id)?.textContent ?? 'null');
}

function byDriver(results: readonly FieldResult[]): [string, string, string][] {
  return results.map((r) => [r.driver, r.outcome, r.value]);
}

describe('MUI 9 + Ant Design 6', () => {
  it('fills selects and autocompletes with the wanted option, through each adapter', async () => {
    unmount = mountReactWidgets(container());

    const results = await fillFrame(document, { text: 'Pro', pick: first });

    expect(await state('mui-state')).toEqual({
      plan: 'pro',
      tags: ['pro'],
      city: 'Pro',
      cities: ['Pro'],
    });
    expect(await state('antd-state')).toMatchObject({ plan: 'pro', tags: ['pro'], place: null });
    expect(byDriver(results)).toEqual([
      ['mui-select', 'filled', 'Pro'],
      ['mui-select', 'filled', 'Pro'],
      ['mui-autocomplete', 'filled', 'Pro'],
      ['mui-autocomplete', 'filled', 'Pro'],
      ['rating', 'skipped', ''],
      ['antd-select', 'filled', 'Pro'],
      ['antd-select', 'filled', 'Pro'],
      ['antd-select', 'generic', '北海道'],
      ['cascader', 'skipped', ''],
    ]);
    expect(results.map((r) => r.key)).toEqual([
      'muiPlan',
      'muiTags',
      'mui-auto',
      'mui-auto-multi',
      'muiRating',
      'antdPlan',
      'antdTags',
      'antdPref',
      'antdPlace',
    ]);
    expect(results.map((r) => r.label)).toEqual([
      'MUI plan',
      'MUI tags',
      'MUI autocomplete',
      'MUI autocomplete multi',
      '',
      'antd plan',
      'antd tags',
      'antd prefecture',
      'antd place',
    ]);
  });

  it('searches a virtualized antd select for an option that is not rendered', async () => {
    unmount = mountReactWidgets(container());

    await fillFrame(document, { text: '沖縄県', pick: first });

    expect(await state('antd-state')).toMatchObject({ pref: '沖縄県' });
  });
});

describe('Vuetify 4 + Element Plus 2', () => {
  it('fills selects and autocompletes with the wanted option, through each adapter', async () => {
    unmount = mountVueWidgets(container());

    const results = await fillFrame(document, { text: 'Pro', pick: first });

    expect(await state('vue-widgets-state')).toEqual({
      vPlan: 'pro',
      vTags: ['pro'],
      vAuto: 'pro',
      rating: 0,
      elPlan: 'pro',
      elTags: ['pro'],
      elSearch: 'pro',
      place: [],
    });
    expect(results.map((r) => [r.key, r.label, r.driver, r.outcome])).toEqual([
      ['vPlan', 'Vuetify plan', 'vuetify-select', 'filled'],
      ['vTags', 'Vuetify tags', 'vuetify-select', 'filled'],
      ['vAuto', 'Vuetify autocomplete', 'vuetify-select', 'filled'],
      ['vRating', '', 'rating', 'skipped'],
      ['elPlan', 'Element plan', 'element-select', 'filled'],
      ['elTags', 'Element tags', 'element-select', 'filled'],
      ['elSearch', 'Element filterable', 'element-select', 'filled'],
      ['#7', 'Element cascader', 'cascader', 'skipped'],
    ]);
    expect(document.querySelectorAll('.v-overlay--active')).toHaveLength(0);
  });
});
