import { mountReactSelect } from './libraries/react-select';
import { mountSelectLibraries } from './libraries/select-libraries';

const app = document.getElementById('app');
const reactApp = document.getElementById('react-app');
if (reactApp !== null) mountReactSelect(reactApp);
if (app !== null) {
  void mountSelectLibraries(app).then(() => {
    document.body.dataset.ready = 'true';
  });
}
