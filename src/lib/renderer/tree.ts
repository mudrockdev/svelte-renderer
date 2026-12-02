/**
 * The framework-agnostic node tree that Svelte renders into.
 *
 * Svelte calls the renderer (see `./index.ts`) to build and mutate this tree; host adapters
 * (React, Vue, …) read it and turn it into their own elements. Every mutation bumps the
 * `version` of the changed node and all of its ancestors, so adapters can cache the output
 * of unchanged subtrees, and notifies the subscribers of the tree's root.
 */

export type NodeKind = 'fragment' | 'element' | 'text' | 'comment';

/**
 * Lets a host adapter react to changes that it applies imperatively instead of through
 * re-rendering (event listeners, DOM properties such as `value`). Set on an element node
 * while the host has a live instance for it (e.g. from a React ref callback).
 */
export interface HostBinding {
	addEventListener(type: string, handler: EventListener, options?: AddEventListenerOptions): void;
	removeEventListener(type: string, handler: EventListener, options?: EventListenerOptions): void;
	setAttribute(name: string, value: unknown): void;
	removeAttribute(name: string): void;
}

export interface Listener {
	type: string;
	handler: EventListener;
	options: AddEventListenerOptions | undefined;
}

interface BaseNode {
	readonly [TREE_NODE]: true;
	/** Unique and stable for the node's lifetime, used as the key in host frameworks */
	readonly id: number;
	parent: ParentNode | null;
	prev: ChildNode | null;
	next: ChildNode | null;
	/** Bumped whenever this node or anything inside it changes */
	version: number;
}

export interface FragmentNode extends BaseNode {
	readonly kind: 'fragment';
	first: ChildNode | null;
	last: ChildNode | null;
	/** Only set on roots created with `createRoot` */
	root: RootState | null;
}

export interface ElementNode extends BaseNode {
	readonly kind: 'element';
	readonly name: string;
	first: ChildNode | null;
	last: ChildNode | null;
	attributes: Map<string, unknown>;
	listeners: Listener[];
	host: HostBinding | null;
}

export interface TextNode extends BaseNode {
	readonly kind: 'text';
	data: string;
}

export interface CommentNode extends BaseNode {
	readonly kind: 'comment';
	data: string;
}

export type ParentNode = FragmentNode | ElementNode;
export type ChildNode = ElementNode | TextNode | CommentNode;
export type TreeNode = ParentNode | ChildNode;

interface RootState {
	subscribers: Set<() => void>;
	scheduled: boolean;
}

let next_id = 1;

/** Marks tree nodes, so they can be told apart from other objects (e.g. React props) */
export const TREE_NODE = Symbol.for('svelte-renderer.node');

/** Whether `value` is a node created by this renderer */
export function isTreeNode(value: unknown): value is TreeNode {
	return typeof value === 'object' && value !== null && TREE_NODE in value;
}

export function createFragment(): FragmentNode {
	return { [TREE_NODE]: true, id: next_id++, kind: 'fragment', parent: null, prev: null, next: null, version: 0, first: null, last: null, root: null };
}

export function createElement(name: string): ElementNode {
	return {
		[TREE_NODE]: true,
		id: next_id++,
		kind: 'element',
		name,
		parent: null,
		prev: null,
		next: null,
		version: 0,
		first: null,
		last: null,
		attributes: new Map(),
		listeners: [],
		host: null
	};
}

export function createText(data: string): TextNode {
	return { [TREE_NODE]: true, id: next_id++, kind: 'text', data, parent: null, prev: null, next: null, version: 0 };
}

export function createComment(data: string): CommentNode {
	return { [TREE_NODE]: true, id: next_id++, kind: 'comment', data, parent: null, prev: null, next: null, version: 0 };
}

/** Creates a fragment that host adapters can mount a component into and subscribe to */
export function createRoot(): FragmentNode {
	const root = createFragment();
	root.root = { subscribers: new Set(), scheduled: false };
	return root;
}

/**
 * Calls `callback` (batched per microtask) whenever anything inside `root` changes.
 * Returns a function that unsubscribes.
 */
export function subscribe(root: FragmentNode, callback: () => void): () => void {
	const state = root.root;
	if (!state) throw new Error('svelte-renderer: can only subscribe to a node created with createRoot()');
	state.subscribers.add(callback);
	return () => state.subscribers.delete(callback);
}

/** Marks `node` and its ancestors as changed, and schedules a notification if they're in a root */
export function touch(node: TreeNode): void {
	let current: TreeNode | null = node;
	let top: TreeNode = node;

	while (current) {
		current.version++;
		top = current;
		current = current.parent;
	}

	const state = top.kind === 'fragment' ? top.root : null;

	if (state && !state.scheduled && state.subscribers.size > 0) {
		state.scheduled = true;
		queueMicrotask(() => {
			state.scheduled = false;
			for (const callback of state.subscribers) callback();
		});
	}
}

export function detach(node: ChildNode): void {
	const parent = node.parent;
	if (!parent) return;

	if (node.prev) node.prev.next = node.next;
	else parent.first = node.next;

	if (node.next) node.next.prev = node.prev;
	else parent.last = node.prev;

	node.parent = node.prev = node.next = null;
	touch(parent);
}

export function insert(parent: ParentNode, node: TreeNode, anchor: ChildNode | null): void {
	if (node.kind === 'fragment') {
		// inserting a fragment moves its children and leaves it empty
		let child = node.first;
		while (child) {
			const next: ChildNode | null = child.next;
			insert(parent, child, anchor);
			child = next;
		}
		return;
	}

	if (node.parent) detach(node);

	node.parent = parent;
	node.next = anchor;

	if (anchor) {
		node.prev = anchor.prev;
		if (anchor.prev) anchor.prev.next = node;
		else parent.first = node;
		anchor.prev = node;
	} else {
		node.prev = parent.last;
		if (parent.last) parent.last.next = node;
		else parent.first = node;
		parent.last = node;
	}

	touch(parent);
}

/** Converts an attribute value to the string the DOM would store */
export function attributeToString(value: unknown): string {
	switch (typeof value) {
		case 'string':
			return value;
		case 'number':
		case 'boolean':
		case 'bigint':
			return String(value);
		default:
			return Object.prototype.toString.call(value);
	}
}
