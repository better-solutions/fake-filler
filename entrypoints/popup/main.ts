import { mount } from 'svelte';
import App from './App.svelte';

const target = document.getElementById('app');
if (target === null) throw new Error('Popup root #app is missing');

export default mount(App, { target });
