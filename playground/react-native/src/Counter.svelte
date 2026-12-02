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

<view style="flex-direction: row; align-items: center; gap: 12px">
	<pressable
		style="padding: 12px; border-radius: 8px; background-color: #ff3e00"
		onpress={() => onchange?.(++count)}
	>
		<text style="color: white; font-weight: bold">clicked {count} times</text>
	</pressable>
	{#if children}{@render children()}{/if}
</view>
