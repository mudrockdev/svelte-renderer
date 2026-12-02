import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { snippet, toReact } from '../src/lib/react/index.js';
import CounterSvelte from './fixtures/Counter.svelte';
import CardSvelte from './fixtures/Card.svelte';
import LifecycleSvelte from './fixtures/Lifecycle.svelte';

const Counter = toReact(CounterSvelte);
const Card = toReact(CardSvelte);
const Lifecycle = toReact(LifecycleSvelte);

describe('server rendering (Node, svelte-custom-renderer condition)', () => {
	it('runs without a DOM', () => {
		expect(typeof window).toBe('undefined');
	});

	it('renders Svelte components to HTML through React', () => {
		const html = renderToString(h(Counter, { start: 4, label: 'n' }));
		expect(html).toBe(
			'<button style="color:red;font-size:12px" class="counter big">n: 4</button>'
		);
	});

	it('renders children, element props and render props', () => {
		const html = renderToString(
			h(
				Card,
				{ title: 'T', header: h('em', null, 'H'), items: ['a'], row: snippet((i: unknown) => h('b', null, String(i))) },
				'kids'
			)
		);
		expect(html).toBe(
			'<section><header><em>H</em></header> <h2>T</h2> <p><b>a</b></p> <div class="inner">kids</div></section>'
		);
	});

	it('does not run onMount and cleans up after rendering', () => {
		const log: string[] = [];
		renderToString(h(Lifecycle, { log }));
		expect(log).toEqual([]);
	});
});
