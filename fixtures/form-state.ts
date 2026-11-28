/**
 * Mirror a plain form into `#state` the way a framework model would: rebuilt
 * from input/change events, with a submit counter that must stay 0.
 */
export function trackFormState(formId: string): void {
  const form = document.getElementById(formId);
  const state = document.getElementById('state');
  if (!(form instanceof HTMLFormElement) || state === null) return;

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
