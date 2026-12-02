<script lang="ts">
	let { start = 0, label = 'count', onchange }: { start?: number; label?: string; onchange?: (n: number) => void } = $props();
	// svelte-ignore state_referenced_locally
	let count = $state(start);

	export function reset() {
		count = 0;
	}
</script>

<button class="counter" class:big={count > 2} style="color: red; font-size: 12px" onclick={() => { count++; onchange?.(count); }}>
	{label}: {count}
</button>
