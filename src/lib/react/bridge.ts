import {
	createElement,
	Fragment,
	isValidElement,
	useEffect,
	useImperativeHandle,
	useLayoutEffect,
	useReducer,
	useRef,
	useSyncExternalStore,
	type CSSProperties,
	type ForwardRefExoticComponent,
	type ReactNode,
	type Ref,
	type RefAttributes
} from 'react';
import type { Component, Snippet } from 'svelte';
import type { ComponentMeta } from '../compiler/analyze.js';
import { createInstance, type SvelteInstance } from '../core/instance.js';
import { slotSnippet } from '../core/slots.js';
import { changeCallbackName, styleToString } from '../core/style.js';
import type { AnyComponent, Props } from '../core/types.js';
import type { FragmentNode } from '../renderer/tree.js';
import { isRenderProp, SlotContext, type RenderProp } from './slots.js';

/** How a React-based host turns the tree into elements, and which prop conventions it uses */
export interface ReactHost {
	render(root: FragmentNode): ReactNode[];
	/**
	 * `'dom'`: `className` → `class` and style objects → CSS strings (React DOM conventions).
	 * `'native'`: props are passed as they are (React Native style objects and arrays).
	 */
	props: 'dom' | 'native';
}

const is_server = typeof window === 'undefined';
const useIsomorphicLayoutEffect = is_server ? useEffect : useLayoutEffect;

/**
 * Instances are created during render, so that the first render already contains the
 * component's output (this makes server rendering and hydration work). React can discard
 * a render without committing it, so instances that are never committed are destroyed
 * after this delay.
 */
const UNCOMMITTED_TIMEOUT = 10_000;

class Holder {
	instance: SvelteInstance;
	retained = false;
	timeout: ReturnType<typeof setTimeout> | undefined;
	/** The latest React props, for `on<Prop>Change` callbacks */
	props: Props;

	constructor(
		readonly component: AnyComponent,
		svelte_props: Props,
		props: Props
	) {
		this.props = props;
		this.instance = createInstance(component, svelte_props, {
			onPropWrite: (key, value) => {
				const callback = this.props[changeCallbackName(key)];
				if (typeof callback === 'function') (callback as (value: unknown) => void)(value);
			}
		});

		if (!is_server) {
			this.timeout = setTimeout(() => {
				if (!this.retained) this.instance.destroy();
			}, UNCOMMITTED_TIMEOUT);
		}
	}

	/** Returns false if the instance was already destroyed and needs to be re-created */
	retain(): boolean {
		clearTimeout(this.timeout);
		this.retained = true;
		return !this.instance.destroyed;
	}

	release(): void {
		this.retained = false;
		// deferred, so StrictMode's unmount + remount of effects keeps the instance
		queueMicrotask(() => {
			if (!this.retained) this.instance.destroy();
		});
	}
}

export const EMPTY_META: ComponentMeta = { snippets: [], bindables: [], exports: [] };

/**
 * Splits React props into Svelte props and host content for slot placeholders, translating
 * React conventions: `className` → `class`, style objects → CSS strings, and React content
 * (children, elements, render functions) for snippet props → snippets.
 */
const warned_uncontrolled = new WeakSet<ComponentMeta>();

/**
 * `on<Prop>Change` only fires when `<prop>` is passed too: without it, Svelte keeps a `$bindable`
 * prop local to the component, and it can't be given a setter without a value (passing
 * `undefined` is an error when the prop has a fallback).
 */
function warn_uncontrolled(props: Props, meta: ComponentMeta): void {
	if (warned_uncontrolled.has(meta)) return;
	for (const prop of meta.bindables) {
		if (props[prop] === undefined && typeof props[changeCallbackName(prop)] === 'function') {
			warned_uncontrolled.add(meta);
			console.warn(
				`[svelte-renderer] ${changeCallbackName(prop)} is only called when \`${prop}\` is passed too ` +
					`(e.g. ${prop}={state} ${changeCallbackName(prop)}={setState}).`
			);
			return;
		}
	}
}

function split_props(props: Props, meta: ComponentMeta, host: ReactHost) {
	const svelte_props: Props = {};
	const slots: Props = {};

	if (meta.bindables.length > 0) warn_uncontrolled(props, meta);

	for (const key in props) {
		const value = props[key];
		// like a missing prop in Svelte: the component's fallback value applies
		if (value === undefined) continue;

		if (key === 'children' || meta.snippets.includes(key)) {
			if (value === null || value === false) continue;
			slots[key] = value;
			svelte_props[key] = slotSnippet(key);
		} else if (isValidElement(value) || isRenderProp(value)) {
			// components wrapped without build-time metadata
			slots[key] = value;
			svelte_props[key] = slotSnippet(key);
		} else if (host.props === 'native') {
			svelte_props[key] = value;
		} else if (key === 'className') {
			if (!('class' in props)) svelte_props.class = value;
		} else if (key === 'style' && typeof value === 'object' && value !== null) {
			svelte_props.style = styleToString(value as Record<string, unknown>);
		} else {
			svelte_props[key] = value;
		}
	}

	return { svelte_props, slots };
}

export function useSvelte(
	component: AnyComponent,
	meta: ComponentMeta,
	props: Props,
	ref: Ref<unknown> | undefined,
	host: ReactHost
): ReactNode {
	const { svelte_props, slots } = split_props(props, meta, host);
	const holder_ref = useRef<Holder | null>(null);
	const [, rerender] = useReducer((n: number) => n + 1, 0);

	let holder = holder_ref.current;
	if (!holder || holder.instance.destroyed || holder.component !== component) {
		holder = holder_ref.current = new Holder(component, svelte_props, props);
	}

	const instance = holder.instance;

	const { subscribe, getVersion } = instance;
	useSyncExternalStore(subscribe, getVersion, getVersion);

	useIsomorphicLayoutEffect(() => {
		holder.props = props;
		instance.update(svelte_props);
	});

	useEffect(() => {
		if (!holder.retain()) rerender();
		return () => holder.release();
	}, [holder]);

	useImperativeHandle(ref, () => instance.exports, [instance]);

	const output = createElement(
		SlotContext.Provider,
		{ value: slots },
		createElement(Fragment, null, ...host.render(instance.root))
	);

	// on the server, nothing is committed, so the instance is done once its output exists
	if (is_server) instance.destroy();

	return output;
}

/** Snippet props become React content: `ReactNode` without arguments, render functions with them */
export type ReactProp<T> = [NonNullable<T>] extends [Snippet<infer Args>]
	? Args extends [] ? ReactNode : RenderProp<Args>
	: T;

export type Capitalized<K> = K extends string ? Capitalize<K> : never;

/** The React props of a Svelte component with props `P` and `$bindable` props `Bindings` */
export type ReactProps<P, Bindings extends keyof P | '' = ''> = {
	// `as` keeps the `?` modifiers, unlike iterating over `Exclude<keyof P, …>`
	// `$$events`/`$$slots` are internal props of components typed in legacy mode
	[K in keyof P as K extends 'class' | 'style' | `$$${string}` ? never : K]: ReactProp<P[K]>;
} & ('class' extends keyof P ? { className?: P['class'] } : unknown) &
	('style' extends keyof P ? { style?: CSSProperties | P['style'] } : unknown) & {
		[K in Exclude<Bindings, ''> as `on${Capitalized<K>}Change`]?: (
			value: Exclude<P[K & keyof P], undefined>
		) => void;
	};

export type ReactComponent<
	P,
	Exports = Record<string, unknown>,
	Bindings extends keyof P | '' = ''
> = ForwardRefExoticComponent<ReactProps<P, Bindings> & RefAttributes<Exports>>;

/** The React component type for a Svelte component type (used by the generated declarations) */
export type ReactComponentOf<C> =
	C extends Component<infer P, infer Exports, infer Bindings>
		? ReactComponent<P, Exports, Bindings & (keyof P | '')>
		: never;

export interface ToReactOptions {
	/** Display name in React DevTools */
	name?: string;
	/** Build-time metadata (added by the bundler plugins) */
	meta?: ComponentMeta;
}
