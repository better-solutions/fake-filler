/**
 * A library-free APG select-only combobox: `div[role=combobox]` that opens a
 * body-level `role=listbox` portal on click, sets `aria-controls` only while
 * open, and commits on option click. `multiple` makes the listbox
 * `aria-multiselectable` and keeps it open after a click, like the libraries do.
 * `rendered` virtualizes the list: only that many rows exist, each carrying the
 * full length as `aria-setsize`. `searchable` makes the combobox an editable
 * `input` (`aria-autocomplete=list`) whose text filters the options.
 */
export function mountAriaCombobox(
  container: HTMLElement,
  options: {
    id: string;
    label: string;
    items: readonly string[];
    multiple?: boolean;
    initial?: readonly string[];
    rendered?: number;
    searchable?: boolean;
  },
  onChange: (value: readonly string[]) => void,
): void {
  const multiple = options.multiple ?? false;
  let value: string[] = [...(options.initial ?? [])];
  let listbox: HTMLElement | null = null;

  const label = document.createElement('span');
  label.id = `${options.id}-label`;
  label.textContent = options.label;
  const searchable = options.searchable ?? false;
  const box = document.createElement(searchable ? 'input' : 'div');
  box.id = options.id;
  box.tabIndex = 0;
  if (searchable) box.setAttribute('aria-autocomplete', 'list');
  const query = (): string => (box instanceof HTMLInputElement ? box.value : '');
  box.setAttribute('role', 'combobox');
  box.setAttribute('aria-haspopup', 'listbox');
  box.setAttribute('aria-expanded', 'false');
  box.setAttribute('aria-labelledby', label.id);
  container.append(label, box);

  const render = (): void => {
    if (box instanceof HTMLInputElement) box.dataset.value = value.join(', ');
    else box.textContent = value.join(', ');
    for (const option of listbox?.querySelectorAll('[role=option]') ?? []) {
      option.setAttribute('aria-selected', String(value.includes(option.textContent)));
    }
    onChange(value);
  };

  const close = (): void => {
    listbox?.remove();
    listbox = null;
    box.removeAttribute('aria-controls');
    box.setAttribute('aria-expanded', 'false');
  };

  const open = (): void => {
    listbox = document.createElement('ul');
    listbox.id = `${options.id}-listbox`;
    listbox.setAttribute('role', 'listbox');
    if (multiple) listbox.setAttribute('aria-multiselectable', 'true');
    const matching = options.items.filter((item) => item.includes(query()));
    for (const [index, item] of matching.slice(0, options.rendered).entries()) {
      const option = document.createElement('li');
      option.setAttribute('role', 'option');
      option.setAttribute('aria-setsize', String(matching.length));
      option.setAttribute('aria-posinset', String(index + 1));
      option.textContent = item;
      option.addEventListener('click', () => {
        if (multiple) {
          value = value.includes(item) ? value.filter((v) => v !== item) : [...value, item];
        } else {
          value = [item];
          if (box instanceof HTMLInputElement) box.value = item;
          close();
        }
        render();
      });
      listbox.append(option);
    }
    document.body.append(listbox);
    box.setAttribute('aria-controls', listbox.id);
    box.setAttribute('aria-expanded', 'true');
    render();
  };

  box.addEventListener('click', () => {
    if (listbox === null) open();
    else close();
  });
  box.addEventListener('input', () => {
    close();
    open();
  });
  box.addEventListener('keydown', (event) => {
    if (event instanceof KeyboardEvent && event.key === 'Escape') close();
  });
  render();
}
