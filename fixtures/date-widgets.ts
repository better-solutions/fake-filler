import { mountDatePickers } from './libraries/date-pickers';
import { mountReactDates } from './libraries/react-dates';
import { mountVueDates } from './libraries/vue-dates';

const pickers = document.getElementById('pickers');
const react = document.getElementById('react');
const vue = document.getElementById('vue');
if (react !== null) mountReactDates(react);
if (vue !== null) mountVueDates(vue);
if (pickers !== null) {
  void mountDatePickers(pickers).then(() => {
    document.body.dataset.ready = 'true';
  });
}
