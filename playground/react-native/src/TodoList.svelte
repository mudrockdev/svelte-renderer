<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		initial = [],
		item,
		text = $bindable('')
	}: { initial?: string[]; item: Snippet<[string, boolean]>; text?: string } = $props();

	// svelte-ignore state_referenced_locally
	let todos = $state(initial.map((text, id) => ({ id, text, done: false })));

	function add() {
		if (!text) return;
		todos.push({ id: todos.length, text, done: false });
		text = '';
	}
</script>

<!-- HTML element names work too: <div> → View, <span> → Text, <button> → Pressable -->
<div style="gap: 8px">
	<view style="flex-direction: row; gap: 8px">
		<text-input
			style="flex: 1; border-width: 1px; padding: 8px"
			value={text}
			onchangetext={(value: string) => (text = value)}
			placeholder="new todo"
		/>
		<button onclick={add}><span>add</span></button>
	</view>

	{#each todos as todo (todo.id)}
		<pressable style="flex-direction: row; gap: 8px" onpress={() => (todo.done = !todo.done)}>
			<text>{todo.done ? '☑' : '☐'}</text>
			{@render item(todo.text, todo.done)}
		</pressable>
	{/each}

	<text>{todos.filter((t) => !t.done).length} left</text>
</div>
