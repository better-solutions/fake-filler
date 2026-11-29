<script lang="ts">
  import type { SettingSource } from '../../src/shared/team';

  /** Where a setting's value comes from: the user's own, the team config, or the built-in default. */
  let { source, testid }: { source: SettingSource; testid: string } = $props();

  const COLORS: Record<SettingSource, string> = {
    mine: 'bg-sky-100 text-sky-800',
    team: 'bg-amber-100 text-amber-800',
    default: 'bg-stone-200 text-stone-600',
  };
</script>

<span class={['rounded px-1 text-xs', COLORS[source]]} data-testid={testid}>{source}</span>
