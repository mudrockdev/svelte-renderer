<script lang="ts">
	import type { Component } from 'svelte';
	// a wrapped component used from Svelte (as Metro gives every importer the wrapped component)
	let { Child }: { Child: Component<{ label?: string }> } = $props();
</script>

<view><Child label="from svelte" /></view>
