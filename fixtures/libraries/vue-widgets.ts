import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import { createApp, reactive } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import 'vuetify/styles';

const PLANS = [
  { value: 'basic', title: 'Basic' },
  { value: 'pro', title: 'Pro' },
  { value: 'ent', title: 'Enterprise' },
];

const template = `
  <v-app>
    <form id="vuetify">
      <v-select id="vPlan" label="Vuetify plan" name="vPlan" v-model="m.vPlan" :items="plans" />
      <v-select id="vTags" label="Vuetify tags" name="vTags" multiple v-model="m.vTags" :items="plans" />
      <v-autocomplete id="vAuto" label="Vuetify autocomplete" name="vAuto" v-model="m.vAuto" :items="plans" />
      <v-rating id="vRating" name="vRating" v-model="m.rating" />
    </form>
    <form id="element">
      <el-form-item label="Element plan">
        <el-select id="elPlan" name="elPlan" v-model="m.elPlan" placeholder="Select">
          <el-option v-for="p in plans" :key="p.value" :label="p.title" :value="p.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="Element tags">
        <el-select id="elTags" name="elTags" v-model="m.elTags" multiple placeholder="Select">
          <el-option v-for="p in plans" :key="p.value" :label="p.title" :value="p.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="Element filterable">
        <el-select id="elSearch" name="elSearch" v-model="m.elSearch" filterable placeholder="Search">
          <el-option v-for="p in plans" :key="p.value" :label="p.title" :value="p.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="Element cascader">
        <el-cascader id="elPlace" v-model="m.place" :options="[{ value: 'jp', label: 'Japan', children: [{ value: 'tokyo', label: 'Tokyo' }] }]" />
      </el-form-item>
    </form>
    <pre id="vue-widgets-state">{{ JSON.stringify(m) }}</pre>
  </v-app>`;

/** Mount Vuetify and Element Plus select-like widgets into `container`; returns an unmount. */
export function mountVueWidgets(container: HTMLElement): () => void {
  const app = createApp({
    template,
    setup() {
      const m = reactive({
        vPlan: null,
        vTags: ['basic', 'ent'],
        vAuto: null,
        rating: 0,
        elPlan: '',
        elTags: ['basic'],
        elSearch: '',
        place: [],
      });
      return { m, plans: PLANS };
    },
  });
  app.use(createVuetify({ components })).use(ElementPlus).mount(container);
  return () => {
    app.unmount();
  };
}
