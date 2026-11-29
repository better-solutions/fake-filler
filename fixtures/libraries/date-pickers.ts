import 'bootstrap-datepicker/dist/css/bootstrap-datepicker.standalone.css';
import flatpickr from 'flatpickr';
import 'flatpickr/dist/flatpickr.css';
import $ from 'jquery';
import 'jquery-ui/themes/base/all.css';
import Pikaday from 'pikaday';
import { Datepicker } from 'vanillajs-datepicker';
import 'vanillajs-datepicker/css/datepicker.css';

/**
 * The standalone date-picker libraries, one input each: jQuery UI,
 * bootstrap-datepicker, Pikaday, vanillajs-datepicker and flatpickr (plain
 * and with `altInput`). `#date-pickers-state` shows every library's own
 * selected date as `YYYY-MM-DD` (or null), read from the library, not the input.
 */
const html = `
  <form id="date-pickers">
    <label for="jqui">jQuery UI date</label>
    <input id="jqui" name="jqui" type="text" />
    <label for="bsdp">Bootstrap date</label>
    <div id="bsdpGroup" class="input-group date">
      <input id="bsdp" name="bsdp" type="text" />
      <span class="input-group-addon">pick</span>
    </div>
    <label for="pika">Pikaday date</label>
    <input id="pika" name="pika" type="text" />
    <label for="vanilla">Vanilla date</label>
    <input id="vanilla" name="vanilla" type="text" />
    <label for="vanillaDmy">Vanilla day first</label>
    <input id="vanillaDmy" name="vanillaDmy" type="text" />
    <label for="fp">Flatpickr date</label>
    <input id="fp" name="fp" type="text" />
    <label for="fpAlt">Flatpickr alt date</label>
    <input id="fpAlt" name="fpAlt" type="text" />
    <button id="date-pickers-submit" type="submit">Submit</button>
  </form>
  <pre id="date-pickers-state"></pre>
  <pre id="date-pickers-submits">0</pre>`;

/** The two jQuery plugins, typed only as far as the fixture calls them. */
declare global {
  interface JQuery {
    datepicker: DatepickerPlugin & { noConflict(): DatepickerPlugin };
    bootstrapDP: DatepickerPlugin;
  }
}

type DatepickerPlugin = (options?: object | string, ...args: unknown[]) => unknown;

function pluginsOf(el: HTMLElement): JQuery {
  return $(el);
}

function isoOf(date: unknown): string | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function input(container: HTMLElement, id: string): HTMLInputElement {
  const el = container.querySelector(`#${id}`);
  if (!(el instanceof HTMLInputElement)) throw new Error(`no #${id}`);
  return el;
}

let plugins: Promise<void> | undefined;

/**
 * jQuery UI and bootstrap-datepicker are browser-global plugins, both called
 * `datepicker`; bootstrap's is renamed `bootstrapDP` with its documented
 * `noConflict`. Loaded once per page.
 */
async function loadJqueryPlugins(): Promise<void> {
  Reflect.set(window, 'jQuery', $);
  // As classic scripts, so both attach to this page's global jQuery (a bundled
  // `require('jquery')` would hand bootstrap-datepicker a copy of its own).
  const [jqueryUi, bootstrapDatepicker] = await Promise.all([
    import('jquery-ui/dist/jquery-ui.js?raw'),
    import('bootstrap-datepicker/dist/js/bootstrap-datepicker.js?raw'),
  ]);
  runScript(jqueryUi.default);
  runScript(bootstrapDatepicker.default);
  $.fn.bootstrapDP = $.fn.datepicker.noConflict();
}

function runScript(source: string): void {
  const script = document.createElement('script');
  script.textContent = source;
  document.head.append(script);
  script.remove();
}

/** Mount the standalone date pickers into `container`; resolves to an unmount. */
export async function mountDatePickers(container: HTMLElement): Promise<() => void> {
  container.innerHTML = html;
  await (plugins ??= loadJqueryPlugins());

  const jqui = input(container, 'jqui');
  pluginsOf(jqui).datepicker();
  // The data API would bind the clashing global; bind the renamed plugin by hand.
  const bsdpGroup = container.querySelector('#bsdpGroup');
  if (!(bsdpGroup instanceof HTMLElement)) throw new Error('no #bsdpGroup');
  // The component markup: the plugin binds the `.input-group.date` around the input.
  pluginsOf(bsdpGroup).bootstrapDP({ format: 'mm/dd/yyyy' });
  const pika = new Pikaday({ field: input(container, 'pika') });
  // Pikaday marks its input only once the calendar is drawn, as after a user opened it.
  pika.show();
  pika.hide();
  const vanilla = new Datepicker(input(container, 'vanilla'));
  const vanillaDmy = new Datepicker(input(container, 'vanillaDmy'), { format: 'dd/mm/yyyy' });
  const fp = flatpickr(input(container, 'fp'), {});
  const fpAlt = flatpickr(input(container, 'fpAlt'), {
    altInput: true,
    altFormat: 'F j, Y',
    dateFormat: 'd/m/Y',
  });

  const state = container.querySelector('#date-pickers-state');
  const render = (): void => {
    if (state === null) return;
    state.textContent = JSON.stringify({
      jqui: isoOf(pluginsOf(jqui).datepicker('getDate')),
      bsdp: isoOf(pluginsOf(bsdpGroup).bootstrapDP('getDate')),
      pika: isoOf(pika.getDate()),
      vanilla: isoOf(vanilla.getDate()),
      vanillaDmy: isoOf(vanillaDmy.getDate()),
      fp: isoOf(fp.selectedDates[0]),
      fpAlt: isoOf(fpAlt.selectedDates[0]),
    });
  };
  render();
  const timer = setInterval(render, 20);
  const form = container.querySelector('form');
  const submits = container.querySelector('#date-pickers-submits');
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (submits !== null) submits.textContent = String(Number(submits.textContent) + 1);
  });

  return () => {
    clearInterval(timer);
    fp.destroy();
    fpAlt.destroy();
    pika.destroy();
    vanilla.destroy();
    vanillaDmy.destroy();
    pluginsOf(jqui).datepicker('destroy');
    pluginsOf(bsdpGroup).bootstrapDP('destroy');
    container.replaceChildren();
  };
}
