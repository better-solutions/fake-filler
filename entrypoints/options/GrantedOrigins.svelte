<script lang="ts">
  let {
    origins,
    onrevoke,
    error,
  }: { origins: readonly string[]; onrevoke: (origin: string) => void; error: string | undefined } =
    $props();
</script>

<div class="flex max-w-2xl flex-col gap-3">
  <p class="text-sm text-stone-500">
    Sites where the extension may fill every frame without a click on its toolbar button.
  </p>
  {#if error}<p class="text-xs text-red-700">{error}</p>{/if}
  <ul class="divide-y divide-stone-200 rounded border border-stone-200" data-testid="granted-list">
    {#each origins as origin (origin)}
      <li class="flex items-center gap-3 px-3 py-2" data-testid="granted-row">
        <span class="flex-1 truncate font-mono text-sm" data-testid="granted-origin">{origin}</span>
        <button
          type="button"
          class="rounded border border-stone-300 bg-white px-2 py-0.5 text-xs hover:bg-red-50"
          data-testid="granted-revoke"
          onclick={() => {
            onrevoke(origin);
          }}
        >
          Revoke
        </button>
      </li>
    {:else}
      <li class="px-3 py-4 text-sm text-stone-400" data-testid="granted-empty">
        No sites have full access. Grant it from a fill report's “Grant access” button.
      </li>
    {/each}
  </ul>
</div>
