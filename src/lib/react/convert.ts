import { createElement, Fragment, type ReactNode, type RefCallback } from 'react';
import {
	attributeToString,
	type ChildNode,
	type ElementNode,
	type HostBinding,
	type ParentNode
} from '../renderer/tree.js';
import { SLOT_TAG } from '../core/slots.js';
import { FORM_ELEMENTS, parseStyle, PROPERTIES, reactPropName } from './attributes.js';
import { SlotOutlet } from './slots.js';

const cache = new WeakMap<ChildNode, { version: number; output: ReactNode }>();

/** Converts the children of a tree node to React nodes, reusing output for unchanged subtrees */
export function renderChildren(parent: ParentNode): ReactNode[] {
	const children: ReactNode[] = [];
	for (let node = parent.first; node; node = node.next) {
		children.push(render_node(node));
	}
	return children;
}

function render_node(node: ChildNode): ReactNode {
	if (node.kind === 'comment') return null;

	const cached = cache.get(node);
	if (cached && cached.version === node.version) return cached.output;

	let output: ReactNode;

	if (node.kind === 'text') {
		// Svelte uses empty text nodes as anchors; React would render them inconsistently in SSR
		output = node.data === '' ? null : createElement(Fragment, { key: node.id }, node.data);
	} else if (node.name === SLOT_TAG) {
		output = createElement(SlotOutlet, {
			key: node.id,
			name: node.attributes.get('name') as string,
			args: node.attributes.get('args') as unknown[] | undefined
		});
	} else {
		const children = renderChildren(node);
		output = createElement(node.name, element_props(node), children.length > 0 ? children : undefined);
	}

	cache.set(node, { version: node.version, output });
	return output;
}

function element_props(node: ElementNode): Record<string, unknown> {
	const props: Record<string, unknown> = { key: node.id, ref: ref_for(node) };
	const is_form = FORM_ELEMENTS.has(node.name);
	const is_custom_element = node.name.includes('-');

	for (const [name, value] of node.attributes) {
		if (value == null) continue;

		if (is_custom_element) {
			props[name === 'class' ? 'className' : name] = value;
		} else if (name === 'style') {
			props.style = typeof value === 'string' ? parseStyle(value) : value;
		} else if (is_form && name === 'value') {
			// live value is applied imperatively (see `ref_for`); this covers SSR and the first render
			props.defaultValue = value;
		} else if (is_form && name === 'checked') {
			props.defaultChecked = value;
		} else {
			props[reactPropName(name)] = value;
		}
	}

	return props;
}

const refs = new WeakMap<ElementNode, RefCallback<Element>>();

/**
 * A stable ref callback per node, which connects the DOM element to the tree node:
 * event listeners and form values are applied directly to the element, with native
 * DOM semantics (the same event objects Svelte components normally receive).
 */
function ref_for(node: ElementNode): RefCallback<Element> {
	let ref = refs.get(node);
	if (ref) return ref;

	ref = (element) => {
		if (element === null) {
			for (const listener of node.listeners) {
				// the element may be reused by React, so clean up
				node.host?.removeEventListener(listener.type, listener.handler, listener.options);
			}
			node.host = null;
			return;
		}

		const binding = dom_binding(node, element);
		node.host = binding;

		for (const listener of node.listeners) {
			binding.addEventListener(listener.type, listener.handler, listener.options);
		}
		if (FORM_ELEMENTS.has(node.name)) {
			for (const name of PROPERTIES) {
				if (node.attributes.has(name)) binding.setAttribute(name, node.attributes.get(name));
			}
		}
	};

	refs.set(node, ref);
	return ref;
}

function dom_binding(node: ElementNode, element: Element): HostBinding {
	const is_form = FORM_ELEMENTS.has(node.name);

	return {
		addEventListener: (type, handler, options) => element.addEventListener(type, handler, options),
		removeEventListener: (type, handler, options) =>
			element.removeEventListener(type, handler, options),
		setAttribute(name, value) {
			if (!is_form || !PROPERTIES.has(name)) return;
			const el = element as HTMLInputElement;
			if (name === 'value') {
				const next = value == null ? '' : attributeToString(value);
				// only write when different, so the caret doesn't jump while typing
				if (el.value !== next) el.value = next;
			} else {
				el.checked = Boolean(value);
			}
		},
		removeAttribute(name) {
			if (!is_form || !PROPERTIES.has(name)) return;
			const el = element as HTMLInputElement;
			if (name === 'value') el.value = '';
			else el.checked = false;
		}
	};
}
