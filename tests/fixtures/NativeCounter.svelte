<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		label = 'count',
		text = $bindable(''),
		children
	}: { label?: string; text?: string; children?: Snippet } = $props();
	let count = $state(0);
</script>

<view style="padding: 8px; flex-direction: row">
	<text>{label}: {count}</text>
	stray text
	<pressable onpress={() => count++}><text>add</text></pressable>
	<text-input value={text} onchangetext={(value: string) => (text = value)} placeholder="type"></text-input>
	<button onclick={() => (count = 0)}><span>reset</span></button>
	{@render children?.()}
</view>
