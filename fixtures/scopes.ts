class ScopeCard extends HTMLElement {
  connectedCallback(): void {
    const shadow = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<label>Email <input id="shadowEmail" name="shadowEmail" type="email"></label>';
  }
}

customElements.define('scope-card', ScopeCard);
