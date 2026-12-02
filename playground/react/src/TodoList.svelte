<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		initial = [],
		item,
		text = $bindable('')
	}: { initial?: string[]; item: Snippet<[string, boolean]>; text?: string } = $props();
	// svelte-ignore state_referenced_locally
	let todos = $state(initial.map((text, id) => ({ id, text, done: false })));

	function add(event: SubmitEvent) {
		event.preventDefault();
		if (!text) return;
		todos.push({ id: todos.length, text, done: false });
		text = '';
	}
</script>

<form onsubmit={add}>
	<input value={text} oninput={(e) => (text = e.currentTarget.value)} placeholder="new todo" />
	<button>add</button>
</form>

<ul>
	{#each todos as todo (todo.id)}
		<li>
			<input type="checkbox" checked={todo.done} onchange={() => (todo.done = !todo.done)} />
			{@render item(todo.text, todo.done)}
		</li>
	{/each}
</ul>
<p>{todos.filter((t) => !t.done).length} left</p>
