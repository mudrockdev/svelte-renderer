import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement as h, StrictMode, createRef, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeComponent } from '../src/lib/compiler/analyze.js';
import { snippet, toReact } from '../src/lib/react/index.js';
import CounterSvelte from './fixtures/Counter.svelte';
import ListSvelte from './fixtures/List.svelte';
import CardSvelte from './fixtures/Card.svelte';
import TextInputSvelte from './fixtures/TextInput.svelte';
import LifecycleSvelte from './fixtures/Lifecycle.svelte';
import FieldSvelte from './fixtures/Field.svelte';

/** what the bundler plugins pass to `toReact` */
const meta = (name: string) =>
	analyzeComponent(readFileSync(`${process.cwd()}/tests/fixtures/${name}`, 'utf-8'));

const Counter = toReact(CounterSvelte);
const List = toReact(ListSvelte);
const Card = toReact(CardSvelte);
const TextInput = toReact(TextInputSvelte);
const Lifecycle = toReact(LifecycleSvelte);
const CardWithMeta = toReact(CardSvelte, { meta: meta('Card.svelte') });
const Field = toReact(FieldSvelte, { meta: meta('Field.svelte') });

/** lets Svelte's microtask-batched effects and the tree notification run */
const tick = () => act(async () => {});

afterEach(cleanup);

describe('toReact', () => {
	it('renders Svelte output as React DOM, mapping class and style', () => {
		const { container } = render(h(Counter, { start: 1 }));
		const button = container.querySelector('button')!;

		expect(button.textContent?.trim()).toBe('count: 1');
		expect(button.className).toBe('counter');
		expect(button.style.color).toBe('red');
		expect(button.style.fontSize).toBe('12px');
	});

	it('handles events with native DOM events and re-renders on state changes', async () => {
		const onchange = vi.fn();
		const { container } = render(h(Counter, { onchange }));
		const button = container.querySelector('button')!;

		fireEvent.click(button);
		fireEvent.click(button);
		fireEvent.click(button);
		await tick();

		expect(onchange).toHaveBeenLastCalledWith(3);
		expect(button.textContent?.trim()).toBe('count: 3');
		expect(button.className).toBe('counter big');
	});

	it('updates props without re-mounting', async () => {
		const { container, rerender } = render(h(Counter, { label: 'a' }));
		const button = container.querySelector('button')!;
		fireEvent.click(button);
		await tick();

		rerender(h(Counter, { label: 'b' }));
		await tick();

		expect(container.querySelector('button')).toBe(button); // same DOM node
		expect(button.textContent?.trim()).toBe('b: 1'); // state kept
	});

	it('renders keyed each blocks, including reordering and removal', async () => {
		const a = { id: 1, name: 'a' };
		const b = { id: 2, name: 'b' };
		const c = { id: 3, name: 'c' };
		const { container, rerender } = render(h(List, { items: [a, b, c] }));
		const text = () => [...container.querySelectorAll('li')].map((li) => li.textContent);
		const first = container.querySelector('li');

		expect(text()).toEqual(['a', 'b', 'c']);

		rerender(h(List, { items: [c, a] }));
		await tick();
		expect(text()).toEqual(['c', 'a']);
		expect(container.querySelectorAll('li')[1]).toBe(first); // moved, not re-created

		rerender(h(List, { items: [] }));
		await tick();
		expect(text()).toEqual(['empty']);
	});

	it('passes children, element props and render props as snippets', async () => {
		const { container, rerender } = render(
			h(
				Card,
				{
					title: 'Title',
					header: h('em', null, 'Header'),
					items: ['x', 'y'],
					row: snippet((item: unknown) => h('b', null, `row ${String(item)}`))
				},
				h('i', null, 'child content')
			)
		);

		expect(container.querySelector('header em')?.textContent).toBe('Header');
		expect([...container.querySelectorAll('p b')].map((b) => b.textContent)).toEqual([
			'row x',
			'row y'
		]);
		// children forwarded through a nested Svelte component
		expect(container.querySelector('.inner i')?.textContent).toBe('child content');

		// new React children update without re-creating the Svelte snippet
		rerender(h(Card, { title: 'Title', items: ['x'] }, h('i', null, 'changed')));
		await tick();
		expect(container.querySelector('.inner i')?.textContent).toBe('changed');
		expect(container.querySelector('header')).toBeNull();
		expect(container.querySelectorAll('p').length).toBe(1);
	});

	it('applies form values imperatively, keeping the input uncontrolled for React', async () => {
		const error = vi.spyOn(console, 'error');
		const { container } = render(h(TextInput, { initial: 'hi' }));
		const [input, checkbox] = container.querySelectorAll('input');

		expect(input.value).toBe('hi');

		fireEvent.input(input, { target: { value: 'hello' } });
		await tick();
		expect(input.value).toBe('HELLO'); // Svelte transformed the value
		expect(container.querySelector('p')?.textContent).toBe('HELLO false');

		fireEvent.click(checkbox);
		await tick();
		expect(container.querySelector('p')?.textContent).toBe('HELLO true');

		expect(error).not.toHaveBeenCalled();
		error.mockRestore();
	});

	it('exposes component exports through ref', async () => {
		const ref = createRef<{ reset(): void }>();
		const { container } = render(h(Counter, { ref }));
		fireEvent.click(container.querySelector('button')!);
		await tick();

		act(() => ref.current!.reset());
		await tick();
		expect(container.querySelector('button')?.textContent?.trim()).toBe('count: 0');
	});

	it('mounts once and destroys on unmount, also in StrictMode', async () => {
		const log: string[] = [];
		const { unmount } = render(h(StrictMode, null, h(Lifecycle, { log })));
		await tick();
		expect(log).toEqual(['mount']);

		unmount();
		await tick();
		expect(log).toEqual(['mount', 'destroy']);
	});

	it('hydrates server-rendered HTML without mismatches', async () => {
		const app = () =>
			h('div', null, h(Counter, { start: 2 }), h(Card, { title: 'T', items: ['a'], row: snippet((i: unknown) => h('b', null, String(i))) }, 'kids'));

		const html = renderToString(app());
		const container = document.createElement('div');
		container.innerHTML = html;
		document.body.appendChild(container);
		const server_button = container.querySelector('button');

		const errors: unknown[] = [];
		const error = vi.spyOn(console, 'error').mockImplementation((...args) => errors.push(args));
		let root!: ReturnType<typeof hydrateRoot>;
		act(() => {
			root = hydrateRoot(container, app(), { onRecoverableError: (e) => errors.push(e) });
		});

		expect(errors).toEqual([]);
		expect(container.querySelector('button')).toBe(server_button); // hydrated, not replaced

		fireEvent.click(server_button!);
		await tick();
		expect(server_button?.textContent?.trim()).toBe('count: 3');

		act(() => root.unmount());
		container.remove();
		error.mockRestore();
	});

	it('accepts plain render functions and React content for snippet props (with build-time metadata)', () => {
		const { container } = render(
			h(CardWithMeta, {
				header: 'plain text header',
				items: ['x'],
				row: (item: string) => h('b', null, `row ${item}`)
			})
		);
		expect(container.querySelector('header')?.textContent).toBe('plain text header');
		expect(container.querySelector('p b')?.textContent).toBe('row x');
	});

	it('maps className and style objects like a React component', () => {
		const { container } = render(h(Field, { className: 'field', style: { fontSize: 12, opacity: 0.5 } }));
		const input = container.querySelector('input')!;
		expect(input.className).toBe('field');
		expect(input.style.fontSize).toBe('12px');
		expect(input.style.opacity).toBe('0.5');
	});

	it('supports controlled $bindable props with on<Prop>Change', async () => {
		function Parent() {
			const [value, setValue] = useState('a');
			return h('div', null, h(Field, { value, onValueChange: setValue }), h('span', null, `parent: ${value}`));
		}
		const { container } = render(h(Parent));
		const input = container.querySelector('input')!;

		fireEvent.input(input, { target: { value: 'typed' } });
		await tick();

		expect(container.querySelector('span')?.textContent).toBe('parent: typed');
		expect(container.querySelector('output')?.textContent).toBe('typed');
	});

	it('keeps uncontrolled $bindable writes across unrelated parent re-renders', async () => {
		const { container, rerender } = render(h(Field, { value: 'a', className: 'x' }));
		fireEvent.input(container.querySelector('input')!, { target: { value: 'local' } });
		await tick();

		rerender(h(Field, { value: 'a', className: 'y' })); // same value prop
		await tick();
		expect(container.querySelector('output')?.textContent).toBe('local');

		rerender(h(Field, { value: 'b', className: 'y' })); // parent changes it
		await tick();
		expect(container.querySelector('output')?.textContent).toBe('b');
	});

	it('warns once when on<Prop>Change is passed without the prop', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const Uncontrolled = toReact(FieldSvelte, { meta: meta('Field.svelte') });
		render(h('div', null, h(Uncontrolled, { onValueChange: () => {} }), h(Uncontrolled, { onValueChange: () => {} })));
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('onValueChange is only called when `value` is passed');
		warn.mockRestore();
	});
});
