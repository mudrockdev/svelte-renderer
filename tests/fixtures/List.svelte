<script lang="ts">
	let { items }: { items: { id: number; name: string }[] } = $props();
</script>

<ul>
	{#each items as item (item.id)}
		<li>{item.name}</li>
	{:else}
		<li>empty</li>
	{/each}
</ul>
