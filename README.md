# @mudrock/svelte-renderer

> 🚧 **In early development.** Not ready for use yet. The API below is the goal, not what's published today.

Use Svelte 5 components as native components in **React, Next.js, Preact, Vue, Nuxt and Solid**.

`svelte-renderer` is built on Svelte's [custom renderer](https://svelte.dev/docs/svelte/custom-renderers) API (`svelte@>=5.59`). Svelte handles state and reactivity, and your framework renders the output. Because your framework owns the output, it can also work with React renderers that don't target the browser, such as React Native.

```tsx
// App.tsx
import Counter from './Counter.svelte';

export default function App() {
	return <Counter start={5} onchange={(n) => console.log(n)} />;
}
```

```svelte
<!-- Counter.svelte -->
<script lang="ts">
	let { start = 0, onchange } = $props();
	let count = $state(start);
</script>

<button onclick={() => onchange?.(++count)}>{count}</button>
```

## Status

See [ROADMAP.md](./ROADMAP.md) for the plan.

## License

[MIT](./LICENSE)
