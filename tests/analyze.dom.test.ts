import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeComponent } from '../src/lib/compiler/analyze.js';

const fixture = (name: string) =>
	analyzeComponent(readFileSync(`${process.cwd()}/tests/fixtures/${name}`, 'utf-8'));

describe('analyzeComponent', () => {
	it('finds snippet props from {@render} and Snippet types', () => {
		expect(fixture('Card.svelte').snippets.sort()).toEqual(['children', 'header', 'row']);
	});

	it('finds $bindable props and exports', () => {
		expect(fixture('Field.svelte').bindables).toEqual(['value']);
		expect(fixture('Counter.svelte').exports).toEqual(['reset']);
	});

	it('follows renamed props, interfaces and optional calls', () => {
		const meta = analyzeComponent(`<script lang="ts">
			import type { Snippet } from 'svelte';
			interface Base { footer?: Snippet }
			interface Props extends Base { header?: Snippet<[number]>; label: string }
			let { header: h, footer, label, item }: Props & { item?: Snippet } = $props();
		</script>
		{@render h?.(1)}`);
		expect(meta.snippets.sort()).toEqual(['footer', 'header', 'item']);
	});

	it('detects snippets without TypeScript', () => {
		const meta = analyzeComponent(`<script>let { row, items } = $props();</script>
			{#each items as item}{@render row(item)}{/each}`);
		expect(meta.snippets).toEqual(['row']);
	});

	it('never throws on invalid components', () => {
		expect(analyzeComponent('<script>let {</script>')).toEqual({ snippets: [], bindables: [], exports: [] });
	});
});
