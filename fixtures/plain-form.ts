const form = document.getElementById('signup');
const state = document.getElementById('state');

if (form instanceof HTMLFormElement && state !== null) {
  const model: Record<string, string> = {};
  let submits = 0;
  const render = (): void => {
    state.textContent = JSON.stringify({ ...model, submits });
  };
  form.addEventListener('input', (event) => {
    if (event.target instanceof HTMLInputElement && event.target.type === 'text') {
      model[event.target.name] = event.target.value;
      render();
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submits += 1;
    render();
  });
  render();
}
