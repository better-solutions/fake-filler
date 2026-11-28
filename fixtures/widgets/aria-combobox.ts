/**
 * A library-free APG select-only combobox: `div[role=combobox]` that opens a
 * body-level `role=listbox` portal on click, sets `aria-controls` only while
 * open, and commits on option click. `multiple` makes the listbox
 * `aria-multiselectable` and keeps it open after a click, like the libraries do.
 */
export function mountAriaCombobox(
  container: HTMLElement,
  options: {
    id: string;
    label: string;
    items: readonly string[];
    multiple?: boolean;
    initial?: readonly string[];
  },
  onChange: (value: readonly string[]) => void,
): void {
  const multiple = options.multiple ?? false;
  let value: string[] = [...(options.initial ?? [])];
  let listbox: HTMLElement | null = null;

  const label = document.createElement('span');
  label.id = `${options.id}-label`;
  label.textContent = options.label;
  const box = document.createElement('div');
  box.id = options.id;
  box.tabIndex = 0;
  box.setAttribute('role', 'combobox');
  box.setAttribute('aria-haspopup', 'listbox');
  box.setAttribute('aria-expanded', 'false');
  box.setAttribute('aria-labelledby', label.id);
  container.append(label, box);

  const render = (): void => {
    box.textContent = value.join(', ');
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
    for (const item of options.items) {
      const option = document.createElement('li');
      option.setAttribute('role', 'option');
      option.textContent = item;
      option.addEventListener('click', () => {
        if (multiple) {
          value = value.includes(item) ? value.filter((v) => v !== item) : [...value, item];
        } else {
          value = [item];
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
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  render();
}
