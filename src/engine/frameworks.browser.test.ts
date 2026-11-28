import { afterEach, describe, expect, it } from 'vitest';
import { mountAngularForm } from '../../fixtures/frameworks/angular-form';
import { mountReactForm } from '../../fixtures/frameworks/react-form';
import { mountVueForm } from '../../fixtures/frameworks/vue-form';
import { TEST_RECORD } from '../shared/test-record';
import { fillFrame } from './fill-frame';
import { valueFor } from './format/value';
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

async function readState(): Promise<unknown> {
  // Let the framework render its model after the last event.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return JSON.parse(document.querySelector('#state')?.textContent ?? 'null');
}

const fill = () => fillFrame(document, { record: TEST_RECORD, pick: first });

const FREE_TEXT = valueFor(
  TEST_RECORD,
  { fieldType: 'freeText', decidedBy: 'label', formatHints: {} },
  { kind: 'text', inputType: 'textarea' },
);

describe('framework models are updated, not just the DOM', () => {
  it('React + react-hook-form', async () => {
    unmount = mountReactForm(container());

    const results = await fill();

    expect(await readState()).toEqual({
      name: 'Jane Doe',
      age: '36',
      born: '1990-04-05',
      bio: FREE_TEXT,
      agree: true,
      plan: 'basic',
      country: 'US',
      tags: ['a'],
      submits: 0,
    });
    expect(results.map((r) => [r.label, r.fieldType, r.decidedBy, r.outcome])).toEqual([
      ['Name', 'fullName', 'label', 'filled'],
      ['Age', 'age', 'label', 'filled'],
      ['Born', 'generic', 'generic', 'generic'],
      ['Bio', 'freeText', 'label', 'filled'],
      ['Agree', 'generic', 'generic', 'generic'],
      ['Plan', 'generic', 'generic', 'generic'],
      ['Country', 'country', 'label', 'filled'],
      ['Tags', 'generic', 'generic', 'generic'],
    ]);
  });

  it('Vue 3 v-model, including .lazy and .number', async () => {
    unmount = mountVueForm(container());

    await fill();

    expect(await readState()).toEqual({
      name: 'Jane Doe',
      nick: 'Lorem ipsum',
      age: 36,
      born: '1990-04-05',
      bio: FREE_TEXT,
      agree: true,
      plan: 'basic',
      country: 'US',
      tags: ['a'],
      submits: 0,
    });
  });

  it("Angular reactive forms, including updateOn: 'blur'", async () => {
    unmount = await mountAngularForm(container());

    await fill();

    expect(await readState()).toEqual({
      name: 'Jane Doe',
      tel: TEST_RECORD.phone,
      age: 36,
      born: '1990-04-05',
      bio: FREE_TEXT,
      agree: true,
      plan: 'basic',
      country: 'US',
      submits: 0,
    });
  });
});
