<script lang="ts" generics="T">
  let {
    parse,
    onpaste,
    what = 'rule',
  }: {
    /** Turn pasted JSON into an item, or say why it is not one. */
    parse: (json: string) => { ok: true; value: T } | { ok: false; error: string };
    onpaste: (item: T) => void;
    /** What is pasted: `rule` or `override`. */
    what?: string;
  } = $props();

  let open = $state(false);
  let text = $state('');
  let error = $state<string | undefined>(undefined);

  function add(): void {
    const parsed = parse(text);
    if (!parsed.ok) {
      error = parsed.error;
      return;
    }
    onpaste(parsed.value);
    open = false;
    text = '';
    error = undefined;
  }
</script>

<span class="relative">
  <button
    type="button"
    class="rounded border border-stone-300 bg-white px-2 py-1 text-sm hover:bg-stone-50"
    data-testid="paste-rule"
    onclick={() => (open = !open)}
  >
    Paste {what}
  </button>
  {#if open}
    <div
      class="absolute right-0 z-20 mt-1 flex w-96 flex-col gap-2 rounded border border-stone-300 bg-white p-2 shadow-lg"
    >
      <textarea
        class="h-32 rounded border border-stone-300 p-1 font-mono text-xs"
        placeholder={`Paste a ${what} copied with “Copy as JSON”`}
        data-testid="paste-rule-text"
        bind:value={text}></textarea>
      {#if error}<p class="font-mono text-xs text-red-700" data-testid="paste-rule-error">
          ✕ {error}
        </p>{/if}
      <button
        type="button"
        class="self-end rounded bg-stone-900 px-2 py-1 text-sm text-white"
        data-testid="paste-rule-add"
        onclick={add}
      >
        Add
      </button>
    </div>
  {/if}
</span>
