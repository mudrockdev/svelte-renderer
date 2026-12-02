<!--
	Renders a placeholder node that host adapters replace with host content (e.g. React children).
	`createRawSnippet` can't be used with custom renderers, so the snippet is compiled instead.
-->
<svelte:options customRenderer="@mudrock/svelte-renderer/renderer" />

<script module lang="ts">
	export { slot };
</script>

{#snippet slot(name: string, args: unknown[])}
	<svelte-renderer-slot {name} {args}></svelte-renderer-slot>
{/snippet}
