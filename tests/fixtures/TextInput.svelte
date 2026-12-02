<script lang="ts">
	let { initial = '' }: { initial?: string } = $props();
	// svelte-ignore state_referenced_locally
	let text = $state(initial);
	let checked = $state(false);
</script>

<input value={text} oninput={(e) => (text = e.currentTarget.value.toUpperCase())} />
<input type="checkbox" {checked} onchange={(e) => (checked = e.currentTarget.checked)} />
<p>{text} {checked}</p>
