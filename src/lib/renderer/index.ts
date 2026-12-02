import { createRenderer } from 'svelte/renderer';
import {
	createComment,
	createElement,
	createFragment,
	createText,
	attributeToString,
	detach,
	insert,
	touch,
	type CommentNode,
	type ElementNode,
	type FragmentNode,
	type TextNode
} from './tree.js';

export * from './tree.js';

/**
 * The renderer that components are compiled against
 * (`experimental.customRenderer: '@mudrock/svelte-renderer/renderer'`).
 * It builds a framework-agnostic tree; host adapters turn that tree into their own elements.
 */
const renderer = createRenderer<{
	fragment: FragmentNode;
	element: ElementNode;
	text: TextNode;
	comment: CommentNode;
}>({
	createFragment,
	createElement,
	createText,
	createComment,

	getNodeType: (node) => node.kind,

	getText: (node) => node.data,

	setText(node, text) {
		if (node.data === text) return;
		node.data = text;
		touch(node);
	},

	getAttribute(element, name) {
		const value = element.attributes.get(name);
		return value == null ? null : attributeToString(value);
	},

	setAttribute(element, name, value) {
		if (element.attributes.get(name) === value && element.attributes.has(name)) return;
		element.attributes.set(name, value);
		element.host?.setAttribute(name, value);
		touch(element);
	},

	removeAttribute(element, name) {
		if (!element.attributes.delete(name)) return;
		element.host?.removeAttribute(name);
		touch(element);
	},

	hasAttribute: (element, name) => element.attributes.has(name),

	getFirstChild: (node) => node.first,

	getLastChild: (node) => node.last,

	getNextSibling: (node) => node.next,

	getParent: (node) => node.parent,

	insert,

	remove: detach,

	addEventListener(
		element,
		type,
		handler: EventListener,
		options?: boolean | AddEventListenerOptions
	) {
		const listener = { type, handler, options: normalize_options(options) };
		element.listeners.push(listener);
		element.host?.addEventListener(type, handler, listener.options);
		// hosts that pass listeners as props (React Native) need to re-render
		touch(element);
	},

	removeEventListener(
		element,
		type,
		handler: EventListener,
		options?: boolean | EventListenerOptions
	) {
		const capture = normalize_options(options)?.capture ?? false;
		const index = element.listeners.findIndex(
			(l) => l.type === type && l.handler === handler && (l.options?.capture ?? false) === capture
		);
		if (index === -1) return;
		const [listener] = element.listeners.splice(index, 1);
		element.host?.removeEventListener(type, handler, listener.options);
		touch(element);
	}
});

function normalize_options(
	options: boolean | AddEventListenerOptions | undefined
): AddEventListenerOptions | undefined {
	return typeof options === 'boolean' ? { capture: options } : options;
}

export default renderer;
export { renderer };
