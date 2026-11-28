import { afterEach, describe, expect, it } from 'vitest';
import { mountAngularForm } from '../../fixtures/frameworks/angular-form';
import { mountReactForm } from '../../fixtures/frameworks/react-form';
import { mountVueForm } from '../../fixtures/frameworks/vue-form';
import { fillFrame } from './fill-frame';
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

const fill = () => fillFrame(document, { text: 'Lorem', pick: first });

describe('framework models are updated, not just the DOM', () => {
  it('React + react-hook-form', async () => {
    unmount = mountReactForm(container());

    const results = await fill();

    expect(await readState()).toEqual({
      name: 'Lorem',
      age: '42',
      born: '1990-04-05',
      bio: 'Lorem',
      agree: true,
      plan: 'basic',
      country: 'US',
      tags: ['a'],
      submits: 0,
    });
    expect(results.every((r) => r.outcome === 'filled' || r.outcome === 'generic')).toBe(true);
  });

  it('Vue 3 v-model, including .lazy and .number', async () => {
    unmount = mountVueForm(container());

    await fill();

    expect(await readState()).toEqual({
      name: 'Lorem',
      nick: 'Lorem',
      age: 42,
      born: '1990-04-05',
      bio: 'Lorem',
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
      name: 'Lorem',
      tel: 'Lorem',
      age: 42,
      born: '1990-04-05',
      bio: 'Lorem',
      agree: true,
      plan: 'basic',
      country: 'US',
      submits: 0,
    });
  });
});
