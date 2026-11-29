<script lang="ts">
  let { on, label, onchange }: { on: boolean; label: string; onchange: (on: boolean) => void } =
    $props();
</script>

<button
  type="button"
  role="switch"
  aria-checked={on}
  aria-label={label}
  title={label}
  data-testid="rule-toggle"
  onclick={(event) => {
    event.stopPropagation();
    onchange(!on);
  }}
  class={[
    'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition',
    on ? 'bg-emerald-600' : 'bg-stone-300',
  ]}
>
  <span
    class={[
      'inline-block size-4 rounded-full bg-white shadow transition',
      on ? 'translate-x-4.5' : 'translate-x-0.5',
    ]}
  ></span>
</button>
