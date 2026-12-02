import { createElement, Fragment, type ElementType, type ReactNode } from 'react';
import type { ChildNode, ElementNode, ParentNode } from '../renderer/tree.js';
import { SLOT_TAG } from '../core/slots.js';
import { SlotOutlet } from '../react/slots.js';

/** Element names in Svelte templates → React Native components */
export type ComponentMap = Record<string, ElementType>;

/**
 * Event names that are written in lowercase in Svelte (`onlongpress`) but camelCase in React
 * Native (`onLongPress`). Names written in camelCase (`onLongPress`) need no entry. `click`
 * maps to `press`, so components written with HTML conventions work on native too.
 */
const EVENTS: Record<string, string> = {
	click: 'Press',
	press: 'Press',
	longpress: 'LongPress',
	pressin: 'PressIn',
	pressout: 'PressOut',
	changetext: 'ChangeText',
	submitediting: 'SubmitEditing',
	endediting: 'EndEditing',
	keypress: 'KeyPress',
	selectionchange: 'SelectionChange',
	contentsizechange: 'ContentSizeChange',
	valuechange: 'ValueChange',
	scrollbegindrag: 'ScrollBeginDrag',
	scrollenddrag: 'ScrollEndDrag',
	momentumscrollbegin: 'MomentumScrollBegin',
	momentumscrollend: 'MomentumScrollEnd',
	loadstart: 'LoadStart',
	loadend: 'LoadEnd',
	requestclose: 'RequestClose',
	hoverin: 'HoverIn',
	hoverout: 'HoverOut'
};

/** `press` → `onPress`, `LongPress` → `onLongPress` */
export function eventPropName(type: string): string {
	const name = EVENTS[type] ?? type.charAt(0).toUpperCase() + type.slice(1);
	return `on${name}`;
}

const NUMBER = /^-?\d+(\.\d+)?(px)?$/;

/** `padding: 8px; flex-direction: row` → `{ padding: 8, flexDirection: 'row' }` */
export function parseNativeStyle(css: string): Record<string, string | number> {
	const style: Record<string, string | number> = {};
	for (const declaration of css.split(';')) {
		const colon = declaration.indexOf(':');
		if (colon === -1) continue;
		const property = declaration
			.slice(0, colon)
			.trim()
			.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
		const value = declaration.slice(colon + 1).trim();
		if (!property || !value) continue;
		style[property] = NUMBER.test(value) ? parseFloat(value) : value;
	}
	return style;
}

function combine(handlers: Array<(...args: unknown[]) => unknown>) {
	return handlers.length === 1
		? handlers[0]
		: (...args: unknown[]) => {
				for (const handler of handlers) handler(...args);
			};
}

export interface NativeConverter {
	render(root: ParentNode): ReactNode[];
}

/**
 * Creates a converter from the tree to React Native elements.
 *
 * - element names are looked up in `components` (`<view>` → `View`)
 * - listeners become props (`onpress` → `onPress`), attributes are passed as they are
 * - `style` strings become style objects; style objects and arrays are passed through
 * - text outside a text component is wrapped in one (whitespace between elements is dropped),
 *   since React Native only renders strings inside `<Text>`
 */
export function createNativeConverter(components: ComponentMap): NativeConverter {
	const Text = components.text;
	const cache = new WeakMap<ChildNode, { version: number; in_text: boolean; output: ReactNode }>();
	const warned = new Set<string>();

	function render_children(parent: ParentNode, in_text: boolean): ReactNode[] {
		const children: ReactNode[] = [];
		for (let node = parent.first; node; node = node.next) {
			children.push(render_node(node, in_text));
		}
		return children;
	}

	function render_node(node: ChildNode, in_text: boolean): ReactNode {
		if (node.kind === 'comment') return null;

		const cached = cache.get(node);
		if (cached && cached.version === node.version && cached.in_text === in_text) return cached.output;

		let output: ReactNode;

		if (node.kind === 'text') {
			if (in_text) {
				output = node.data === '' ? null : createElement(Fragment, { key: node.id }, node.data);
			} else {
				const text = node.data.trim();
				output = text === '' ? null : createElement(Text, { key: node.id }, node.data);
			}
		} else if (node.name === SLOT_TAG) {
			output = createElement(SlotOutlet, {
				key: node.id,
				name: node.attributes.get('name') as string,
				args: node.attributes.get('args') as unknown[] | undefined
			});
		} else {
			output = render_element(node);
		}

		cache.set(node, { version: node.version, in_text, output });
		return output;
	}

	function render_element(node: ElementNode): ReactNode {
		const type = components[node.name] ?? components[node.name.toLowerCase()];

		if (!type) {
			if (!warned.has(node.name)) {
				warned.add(node.name);
				console.warn(
					`[svelte-renderer] <${node.name}> has no React Native component. ` +
						`Register one with registerComponents({ '${node.name}': MyComponent }).`
				);
			}
			return null;
		}

		const props: Record<string, unknown> = { key: node.id };

		for (const [name, value] of node.attributes) {
			if (value == null || name === 'class') continue;
			props[name] = name === 'style' && typeof value === 'string' ? parseNativeStyle(value) : value;
		}

		const listeners = new Map<string, Array<(...args: unknown[]) => unknown>>();
		for (const listener of node.listeners) {
			const prop = eventPropName(listener.type);
			const list = listeners.get(prop) ?? [];
			list.push(listener.handler as (...args: unknown[]) => unknown);
			listeners.set(prop, list);
		}
		for (const [prop, handlers] of listeners) props[prop] = combine(handlers);

		const children = render_children(node, type === Text);
		return createElement(type, props, children.length > 0 ? children : undefined);
	}

	return { render: (root) => render_children(root, false) };
}
