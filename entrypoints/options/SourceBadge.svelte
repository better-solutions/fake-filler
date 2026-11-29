<script lang="ts">
  /** Where a setting's value comes from: the user's own, or the built-in default. */
  let { mine, testid }: { mine: boolean; testid: string } = $props();
</script>

<span
  class={['rounded px-1 text-xs', mine ? 'bg-sky-100 text-sky-800' : 'bg-stone-200 text-stone-600']}
  data-testid={testid}
>
  {mine ? 'mine' : 'default'}
</span>
