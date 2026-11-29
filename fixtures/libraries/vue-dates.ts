import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import { createApp, reactive } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import 'vuetify/styles';

/**
 * Vue date widgets: Element Plus date pickers (default format and
 * day-first, plus a date range left alone) and a Vuetify date input.
 * `#vue-dates-state` shows the bound models.
 */
const template = `
  <v-app>
    <form id="vue-dates" @submit.prevent="m.submits++">
      <el-form-item label="Element date">
        <el-date-picker id="elDate" name="elDate" v-model="m.elDate" type="date" value-format="YYYY-MM-DD" placeholder="Pick a day" />
      </el-form-item>
      <el-form-item label="Element day first">
        <el-date-picker id="elDmy" name="elDmy" v-model="m.elDmy" type="date" format="DD/MM/YYYY" value-format="YYYY-MM-DD" placeholder="Pick a day" />
      </el-form-item>
      <el-form-item label="Element range">
        <el-date-picker v-model="m.elRange" type="daterange" value-format="YYYY-MM-DD" />
      </el-form-item>
      <v-date-input id="vDate" label="Vuetify date" name="vDate" v-model="m.vDate" />
      <button type="submit">Submit</button>
    </form>
    <pre id="vue-dates-state">{{ JSON.stringify(state()) }}</pre>
  </v-app>`;

function isoOf(value: unknown): string | null {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return null;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

/** Mount the Vue date widgets into `container`; returns an unmount. */
export function mountVueDates(container: HTMLElement): () => void {
  const app = createApp({
    template,
    setup() {
      const m = reactive<{
        elDate: string | null;
        elDmy: string | null;
        elRange: string[] | null;
        vDate: unknown;
        submits: number;
      }>({ elDate: null, elDmy: null, elRange: null, vDate: null, submits: 0 });
      const state = (): object => ({
        elDate: m.elDate,
        elDmy: m.elDmy,
        elRange: m.elRange,
        vDate: isoOf(m.vDate),
        submits: m.submits,
      });
      return { m, state };
    },
  });
  app.use(createVuetify({ components })).use(ElementPlus).mount(container);
  return () => {
    app.unmount();
  };
}
