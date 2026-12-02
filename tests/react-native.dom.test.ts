import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement as h, useState, type ReactNode } from 'react';
import type { Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeComponent } from '../src/lib/compiler/analyze.js';
import { eventPropName, parseNativeStyle, registerComponents, toReactNative } from '../src/lib/react-native/index.js';
import NativeCounterSvelte from './fixtures/NativeCounter.svelte';
import NativeHostSvelte from './fixtures/NativeHost.svelte';
import CounterSvelte from './fixtures/Counter.svelte';
import NativeMapSvelte from './fixtures/NativeMap.svelte';

const meta = (name: string) =>
	analyzeComponent(readFileSync(`${process.cwd()}/tests/fixtures/${name}`, 'utf-8'));

const NativeCounter = toReactNative(NativeCounterSvelte, { meta: meta('NativeCounter.svelte') });
const NativeHost = toReactNative(NativeHostSvelte);

const tick = () => act(async () => {});

afterEach(cleanup);

describe('toReactNative', () => {
	it('maps elements to native components, and wraps stray text in Text', () => {
		const { container } = render(h(NativeCounter, { label: 'n' }));
		const root = container.firstElementChild!;

		expect(root.getAttribute('data-rn')).toBe('View');
		expect(JSON.parse(root.getAttribute('data-style')!)).toEqual({ padding: 8, flexDirection: 'row' });

		const children = [...root.children].map((el) => el.getAttribute('data-rn'));
		// whitespace between elements is dropped, "stray text" is wrapped in Text
		expect(children).toEqual(['Text', 'Text', 'Pressable', 'TextInput', 'Pressable']);
		expect(root.children[1].textContent?.trim()).toBe('stray text');
		expect(root.querySelector('[data-rn="TextInput"]')?.getAttribute('data-placeholder')).toBe('type');
	});

	it('passes listeners as native event props (onpress, onclick → onPress)', async () => {
		const { container } = render(h(NativeCounter, {}));
		const [add, reset] = container.querySelectorAll('[data-rn="Pressable"]');

		fireEvent.click(add);
		fireEvent.click(add);
		await tick();
		expect(container.querySelector('[data-rn="Text"]')?.textContent).toBe('count: 2');

		fireEvent.click(reset);
		await tick();
		expect(container.querySelector('[data-rn="Text"]')?.textContent).toBe('count: 0');
	});

	it('supports onChangeText and controlled $bindable props', async () => {
		function Parent() {
			const [text, setText] = useState('a');
			return h('div', null, h(NativeCounter, { text, onTextChange: setText }), h('output', null, text));
		}
		const { container } = render(h(Parent));
		const input = container.querySelector('input')!;
		expect(input.value).toBe('a');

		fireEvent.change(input, { target: { value: 'hello' } });
		await tick();
		expect(container.querySelector('output')?.textContent).toBe('hello');
		expect(input.value).toBe('hello');
	});

	it('renders React children inside the component', () => {
		const { container } = render(h(NativeCounter, {}, h('i', null, 'child')));
		expect(container.querySelector('i')?.textContent).toBe('child');
	});

	it('is still a Svelte component when Svelte renders it', () => {
		const NativeCounterWrapped = toReactNative(CounterSvelte);
		// Counter uses <button>, which maps to Pressable. At runtime the wrapper is also a Svelte component
		const { container } = render(
			h(NativeHost, { Child: NativeCounterWrapped as unknown as Component<{ label?: string }> })
		);
		const button = container.querySelector('[data-rn="Pressable"]');
		expect(button?.textContent).toContain('from svelte: 0');
	});

	it('warns once for unknown elements, and supports registering components', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const NativeMap = toReactNative(NativeMapSvelte);

		const first = render(h('div', null, h(NativeMap), h(NativeMap)));
		expect(first.container.querySelector('[data-rn="View"]')?.innerHTML).toBe('');
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('<map-view>');
		first.unmount();
		warn.mockRestore();

		registerComponents({
			'Map-View': ({ zoom, children }: { zoom?: number; children?: ReactNode }) =>
				h('section', { 'data-zoom': zoom }, children)
		});
		const { container } = render(h(NativeMap));
		expect(container.querySelector('section')?.getAttribute('data-zoom')).toBe('3');
		expect(container.querySelector('section')?.textContent).toBe('map');
	});
});

describe('helpers', () => {
	it('maps event names', () => {
		expect(eventPropName('press')).toBe('onPress');
		expect(eventPropName('click')).toBe('onPress');
		expect(eventPropName('longpress')).toBe('onLongPress');
		expect(eventPropName('LongPress')).toBe('onLongPress');
		expect(eventPropName('changetext')).toBe('onChangeText');
		expect(eventPropName('layout')).toBe('onLayout');
	});

	it('parses style strings', () => {
		expect(parseNativeStyle('padding: 8px; margin-top: -4; opacity: 0.5; color: red; width: 50%')).toEqual({
			padding: 8,
			marginTop: -4,
			opacity: 0.5,
			color: 'red',
			width: '50%'
		});
	});
});
