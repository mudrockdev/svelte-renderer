<script lang="ts">
	let {
		value = $bindable(''),
		class: className = '',
		style = ''
	}: { value?: string; class?: string; style?: string } = $props();
</script>

<input class={className} {style} {value} oninput={(e) => (value = e.currentTarget.value)} />
<output>{value}</output>
