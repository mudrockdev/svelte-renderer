import { createContext, useContext, type ReactNode } from 'react';

const RENDER_PROP = Symbol.for('svelte-renderer.render-prop');

/** A render function passed for a snippet prop that takes arguments: `row={(item) => <b>{item}</b>}` */
export type RenderProp<Args extends unknown[]> = (...args: Args) => ReactNode;

/**
 * Marks a function as a render prop. Only needed for components wrapped with `toReact()` by hand:
 * the bundler plugins know which props are snippets, so plain functions work there.
 */
export function snippet<Args extends unknown[]>(fn: (...args: Args) => ReactNode): RenderProp<Args> {
	return Object.assign(fn, { [RENDER_PROP]: true as const });
}

export function isRenderProp(value: unknown): value is RenderProp<unknown[]> {
	return typeof value === 'function' && RENDER_PROP in value;
}

/** Host content for the slot placeholders of the nearest Svelte component, by name */
export const SlotContext = createContext<Record<string, unknown>>({});

export function SlotOutlet({ name, args }: { name: string; args: unknown[] | undefined }): ReactNode {
	const slots = useContext(SlotContext);
	const content = slots[name];
	// slots only hold content for snippet props, so a function is a render function
	if (typeof content === 'function') return (content as RenderProp<unknown[]>)(...(args ?? []));
	return (content ?? null) as ReactNode;
}
