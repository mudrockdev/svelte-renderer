<script lang="ts">
	import type { Snippet } from 'svelte';
	import Inner from './Inner.svelte';

	let { title, header, row, items = [], children }: {
		title?: string;
		header?: Snippet;
		row?: Snippet<[string]>;
		items?: string[];
		children?: Snippet;
	} = $props();
</script>

<section>
	{#if header}<header>{@render header()}</header>{/if}
	<h2>{title}</h2>
	{#each items as item (item)}
		<p>{@render row?.(item)}</p>
	{/each}
	<Inner>{@render children?.()}</Inner>
</section>
