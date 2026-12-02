<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		start = 0,
		onchange,
		children
	}: { start?: number; onchange?: (count: number) => void; children?: Snippet } = $props();
	// svelte-ignore state_referenced_locally
	let count = $state(start);
</script>

<button onclick={() => onchange?.(++count)}>clicked {count} times</button>
{#if children}<p class="children">{@render children()}</p>{/if}

<style>
	button {
		font-weight: bold;
	}
</style>
