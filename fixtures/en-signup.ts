const form = document.getElementById('signup');
const state = document.getElementById('state');

if (form instanceof HTMLFormElement && state !== null) {
  let submits = 0;
  const render = (): void => {
    const model = Object.fromEntries(
      Array.from(new FormData(form), ([name, value]) => [
        name,
        typeof value === 'string' ? value : value.name,
      ]),
    );
    state.textContent = JSON.stringify({ ...model, submits });
  };
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submits += 1;
    render();
  });
  render();
}
