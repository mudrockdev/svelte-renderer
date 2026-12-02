import { forwardRef } from 'react';
import renderer from '../renderer/index.js';
import type { ComponentMeta } from '../compiler/analyze.js';
import type { AnyComponent, Props } from '../core/types.js';
import {
	EMPTY_META,
	useSvelte,
	type ReactComponentOf,
	type ReactHost,
	type ToReactOptions
} from './bridge.js';
import { renderChildren } from './convert.js';

export { snippet, type RenderProp } from './slots.js';
export type { ReactComponent, ReactComponentOf, ReactProps, ToReactOptions } from './bridge.js';

/**
 * The renderer is the default export, so that this module can be used as a custom renderer:
 * `<svelte:options customRenderer="@mudrock/svelte-renderer/react" />`
 */
export default renderer;

const DOM: ReactHost = { render: renderChildren, props: 'dom' };

/**
 * Wraps a Svelte component (compiled with this renderer) as a React component.
 *
 * - props are passed through and updated without re-mounting
 * - `children`, React elements and render functions become snippets (`{@render row(item)}`)
 * - writes to `$bindable` props call `on<Prop>Change` (`value` → `onValueChange`)
 * - `className` and style objects work as in React
 * - `ref` receives the component's exports
 */
export function toReact<C extends AnyComponent>(
	component: C,
	options: ToReactOptions = {}
): ReactComponentOf<C> {
	const meta = options.meta ?? EMPTY_META;
	const wrapped = forwardRef<unknown, Props>((props, ref) =>
		useSvelte(component as AnyComponent, meta, props, ref, DOM)
	);
	wrapped.displayName = `Svelte(${options.name ?? (component.name || 'Component')})`;
	return wrapped as unknown as ReactComponentOf<C>;
}

/** Renders a Svelte component (compiled with this renderer) without wrapping it first */
export const SvelteComponent = forwardRef<
	unknown,
	{ component: AnyComponent; meta?: ComponentMeta; [prop: string]: unknown }
>(({ component, meta, ...props }, ref) =>
	useSvelte(
		component as AnyComponent,
		(meta as ComponentMeta | undefined) ?? EMPTY_META,
		props,
		ref,
		DOM
	)
);
SvelteComponent.displayName = 'SvelteComponent';
