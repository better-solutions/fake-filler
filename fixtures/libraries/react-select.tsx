import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import Select, { type MultiValue, type SingleValue } from 'react-select';
import { PLANS, PREFECTURES } from './react-widgets';

interface Option {
  value: string;
  label: string;
}

const PREFECTURE_OPTIONS: Option[] = PREFECTURES.map((p) => ({ value: p, label: p }));

/**
 * react-select, which has no adapter: its `input[role=combobox]` is driven
 * by the generic ARIA driver. A single select, a multi select with two
 * values, and a searchable prefecture select whose menu only fits a few rows.
 * `#react-select-state` shows react-select's own values.
 */
function ReactSelects() {
  const [plan, setPlan] = useState<SingleValue<Option>>(null);
  const [tags, setTags] = useState<MultiValue<Option>>([PLANS[0], PLANS[2]].filter(isOption));
  const [pref, setPref] = useState<SingleValue<Option>>(null);
  return (
    <form id="react-select">
      <label htmlFor="rsPlan">react-select plan</label>
      <Select inputId="rsPlan" name="rsPlan" options={PLANS} value={plan} onChange={setPlan} />
      <label htmlFor="rsTags">react-select tags</label>
      <Select
        inputId="rsTags"
        name="rsTags"
        isMulti
        options={PLANS}
        value={tags}
        onChange={setTags}
      />
      <label htmlFor="rsPref">react-select prefecture</label>
      <Select
        inputId="rsPref"
        name="rsPref"
        options={PREFECTURE_OPTIONS}
        value={pref}
        onChange={setPref}
        maxMenuHeight={120}
      />
      <pre id="react-select-state">
        {JSON.stringify({
          plan: plan?.value ?? null,
          tags: tags.map((t) => t.value),
          pref: pref?.value ?? null,
        })}
      </pre>
    </form>
  );
}

function isOption(option: Option | undefined): option is Option {
  return option !== undefined;
}

/** Mount the react-select fixture into `container`; returns an unmount. */
export function mountReactSelect(container: HTMLElement): () => void {
  const root = createRoot(container);
  flushSync(() => {
    root.render(<ReactSelects />);
  });
  return () => {
    root.unmount();
  };
}
