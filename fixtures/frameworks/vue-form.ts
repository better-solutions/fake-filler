import { createApp, reactive, ref } from 'vue';

const template = `
  <form id="vue-form" @submit.prevent="submits++">
    <label>Name <input name="name" v-model="m.name" /></label>
    <label>Nick (lazy) <input name="nick" v-model.lazy="m.nick" /></label>
    <label>Age <input name="age" type="number" v-model.number="m.age" /></label>
    <label>Born <input name="born" type="date" v-model="m.born" /></label>
    <label>Bio <textarea name="bio" v-model="m.bio"></textarea></label>
    <label><input type="checkbox" name="agree" v-model="m.agree" /> Agree</label>
    <fieldset>
      <legend>Plan</legend>
      <label><input type="radio" name="plan" value="basic" v-model="m.plan" /> Basic</label>
      <label><input type="radio" name="plan" value="pro" v-model="m.plan" /> Pro</label>
    </fieldset>
    <label>Country
      <select name="country" v-model="m.country">
        <option value="">--</option><option value="US">United States</option><option value="JP">Japan</option>
      </select>
    </label>
    <label>Tags
      <select name="tags" multiple v-model="m.tags">
        <option value="a">A</option><option value="b">B</option><option value="c">C</option>
      </select>
    </label>
    <button type="submit">Submit</button>
    <pre id="state">{{ JSON.stringify({ ...m, submits }) }}</pre>
  </form>`;

/** Mount the Vue 3 v-model fixture into `container`; returns an unmount. */
export function mountVueForm(container: HTMLElement): () => void {
  const app = createApp({
    template,
    setup() {
      const m = reactive({
        name: '',
        nick: '',
        age: '',
        born: '',
        bio: '',
        agree: false,
        plan: '',
        country: '',
        tags: ['b'],
      });
      return { m, submits: ref(0) };
    },
  });
  app.mount(container);
  return () => {
    app.unmount();
  };
}
