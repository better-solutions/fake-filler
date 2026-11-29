/** A custom element holding one labelled field in an open or closed shadow root. */
class ShadowField extends HTMLElement {
  #shadow: ShadowRoot | undefined;

  connectedCallback(): void {
    if (this.#shadow !== undefined) return;
    const mode = this.dataset.mode === 'closed' ? 'closed' : 'open';
    this.#shadow = this.attachShadow({ mode });
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.id = this.dataset.name ?? '';
    input.name = this.dataset.name ?? '';
    input.type = this.dataset.type ?? 'text';
    label.append(`${this.dataset.label ?? ''} `, input);
    this.#shadow.append(label);
    // Mirror the value onto the host so tests can read a closed root's field.
    input.addEventListener('input', () => {
      this.dataset.value = input.value;
    });
  }
}

customElements.define('shadow-field', ShadowField);

const other = document.getElementById('other');
if (other instanceof HTMLIFrameElement) {
  other.src = `http://other.localhost:${location.port}/frame-other.html`;
}

const blank = document.getElementById('blank');
if (blank instanceof HTMLIFrameElement) {
  blank.contentDocument?.body.insertAdjacentHTML(
    'beforeend',
    '<label>Phone <input id="phone" name="phone" type="tel"></label>',
  );
}
