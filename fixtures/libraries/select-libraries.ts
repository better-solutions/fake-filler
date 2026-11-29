import 'choices.js/public/assets/styles/choices.css';
import Choices from 'choices.js';
import $ from 'jquery';
import 'select2/dist/css/select2.css';
import TomSelect from 'tom-select';
import 'tom-select/dist/css/tom-select.css';

/**
 * The select-enhancing libraries, each over an original `<select>` it hides:
 * Select2, Tom Select and Choices.js, one single and one multiple select
 * each. `#select-libraries-state` shows every library's own value(s), read
 * from the library, not from the `<select>`.
 */
const PLAN_OPTIONS = `
  <option value="">Choose…</option>
  <option value="basic">Basic</option>
  <option value="pro">Pro</option>
  <option value="ent">Enterprise</option>`;

const html = `
  <form id="select-libraries">
    <label for="s2Plan">Select2 plan</label>
    <select id="s2Plan" name="s2Plan">${PLAN_OPTIONS}</select>
    <label for="s2Tags">Select2 tags</label>
    <select id="s2Tags" name="s2Tags" multiple>${PLAN_OPTIONS}</select>
    <label for="tsPlan">Tom Select plan</label>
    <select id="tsPlan" name="tsPlan">${PLAN_OPTIONS}</select>
    <label for="tsTags">Tom Select tags</label>
    <select id="tsTags" name="tsTags" multiple>${PLAN_OPTIONS}</select>
    <label for="chPlan">Choices plan</label>
    <select id="chPlan" name="chPlan">${PLAN_OPTIONS}</select>
    <label for="chTags">Choices tags</label>
    <select id="chTags" name="chTags" multiple>${PLAN_OPTIONS}</select>
  </form>
  <pre id="select-libraries-state"></pre>`;

/** Select2's jQuery plugin, typed only as far as the fixture calls it. */
declare global {
  interface JQuery {
    select2(options?: object | string): JQuery;
  }
}

let plugin: Promise<void> | undefined;

/** Select2 attaches to the page's global jQuery, so it runs as a classic script. */
async function loadSelect2(): Promise<void> {
  Reflect.set(window, 'jQuery', $);
  const source = await import('select2/dist/js/select2.js?raw');
  const script = document.createElement('script');
  script.textContent = source.default;
  document.head.append(script);
  script.remove();
}

function select(container: HTMLElement, id: string): HTMLSelectElement {
  const el = container.querySelector(`#${id}`);
  if (!(el instanceof HTMLSelectElement)) throw new Error(`no #${id}`);
  return el;
}

/** Mount the select libraries into `container`; resolves to an unmount. */
export async function mountSelectLibraries(
  container: HTMLElement,
  initial: { tags?: readonly string[] } = { tags: ['basic', 'ent'] },
): Promise<() => void> {
  container.innerHTML = html;
  for (const id of ['s2Tags', 'tsTags', 'chTags']) {
    for (const option of select(container, id).options) {
      option.selected = initial.tags?.includes(option.value) ?? false;
    }
  }
  await (plugin ??= loadSelect2());

  const s2Plan = $(select(container, 's2Plan')).select2({ width: '200px' });
  const s2Tags = $(select(container, 's2Tags')).select2({ width: '200px' });
  const tsPlan = new TomSelect(select(container, 'tsPlan'), {});
  const tsTags = new TomSelect(select(container, 'tsTags'), {});
  const chPlan = new Choices(select(container, 'chPlan'), { searchEnabled: false });
  const chTags = new Choices(select(container, 'chTags'), { removeItemButton: true });

  const state = container.querySelector('#select-libraries-state');
  const render = (): void => {
    if (state === null) return;
    state.textContent = JSON.stringify({
      s2Plan: s2Plan.val(),
      s2Tags: s2Tags.val(),
      tsPlan: tsPlan.getValue(),
      tsTags: tsTags.getValue(),
      chPlan: chPlan.getValue(true),
      chTags: chTags.getValue(true),
    });
  };
  render();
  const timer = setInterval(render, 20);

  return () => {
    clearInterval(timer);
    s2Plan.select2('destroy');
    s2Tags.select2('destroy');
    tsPlan.destroy();
    tsTags.destroy();
    chPlan.destroy();
    chTags.destroy();
    container.replaceChildren();
  };
}
