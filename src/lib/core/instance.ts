import { flushSync, mount, unmount } from 'svelte';
import renderer, { createRoot, subscribe, type FragmentNode } from '../renderer/index.js';
import { createProps, type ReactiveProps } from './props.js';
import type { AnyComponent, Props } from './types.js';

/** A Svelte component mounted into a tree root, independent of any host framework */
export interface SvelteInstance {
	readonly root: FragmentNode;
	readonly exports: Record<string, unknown>;
	readonly destroyed: boolean;
	/** Bumped on every change to the tree, for `useSyncExternalStore`-style snapshots */
	getVersion: () => number;
	subscribe: (callback: () => void) => () => void;
	update: (props: Props) => void;
	destroy: () => void;
}

export function createInstance(
	component: AnyComponent,
	props: Props,
	options: { context?: Map<unknown, unknown>; onPropWrite?: (key: string, value: unknown) => void } = {}
): SvelteInstance {
	const root = createRoot();
	const reactive: ReactiveProps = createProps(props, options.onPropWrite);

	const exports = mount(component, {
		target: root,
		renderer,
		props: reactive.target,
		context: options.context
	}) as Record<string, unknown>;

	// `mount` renders the template synchronously, so the tree is already complete here (needed
	// for server rendering and a hydration-safe first render). Effects (`onMount`, `$effect`)
	// are deliberately not flushed: they run in a microtask on the client, and never on the server.

	let destroyed = false;

	return {
		root,
		exports,
		get destroyed() {
			return destroyed;
		},
		getVersion: () => root.version,
		subscribe: (callback) => subscribe(root, callback),
		update(next) {
			if (destroyed) return;
			reactive.update(next);
			flushSync();
		},
		destroy() {
			if (destroyed) return;
			destroyed = true;
			void unmount(exports);
		}
	};
}
