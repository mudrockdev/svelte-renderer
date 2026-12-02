<script lang="ts">
	import NativeCounter from './NativeCounter.svelte';
	let { label = 'parent' }: { label?: string } = $props();
</script>

<view>
	<text>{label}</text>
	<NativeCounter label="nested" />
</view>
