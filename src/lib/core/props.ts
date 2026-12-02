import { SvelteMap } from 'svelte/reactivity';

export interface ReactiveProps {
	/** The object passed to Svelte's `mount` as `props` */
	readonly target: Record<string, unknown>;
	/**
	 * Applies the props the host passed on its latest render. Only values the host changed since
	 * its previous render are applied, so a value a child wrote to a `$bindable` prop isn't
	 * reverted by an unrelated host re-render (same as `bind:` between Svelte components).
	 */
	update(next: Record<string, unknown>): void;
}

/**
 * Props that Svelte can track, without deeply proxying the values (unlike `$state`).
 * Host values such as React elements or class instances are passed through untouched.
 *
 * Every prop has a setter, so `$bindable` props behave as if the host used `bind:`:
 * writes from the component update the value and call `onWrite`.
 */
export function createProps(
	initial: Record<string, unknown>,
	onWrite?: (key: string, value: unknown) => void
): ReactiveProps {
	const values = new SvelteMap<string, unknown>(Object.entries(initial));
	let last = { ...initial };

	const target = new Proxy<Record<string, unknown>>(
		{},
		{
			get: (_, key) => (typeof key === 'string' ? values.get(key) : undefined),
			has: (_, key) => typeof key === 'string' && values.has(key),
			ownKeys: () => [...values.keys()],
			getOwnPropertyDescriptor(_, key) {
				if (typeof key !== 'string' || !values.has(key)) return undefined;
				return {
					get: () => values.get(key),
					// Svelte uses this setter for `$bindable` props
					set: (value: unknown) => {
						values.set(key, value);
						onWrite?.(key, value);
					},
					enumerable: true,
					configurable: true
				};
			},
			set(_, key, value) {
				if (typeof key !== 'string') return false;
				values.set(key, value);
				onWrite?.(key, value);
				return true;
			},
			deleteProperty(_, key) {
				if (typeof key === 'string') values.delete(key);
				return true;
			}
		}
	);

	return {
		target,
		update(next) {
			for (const key in last) {
				if (!(key in next)) values.delete(key);
			}
			for (const key in next) {
				if (!(key in last) || last[key] !== next[key]) values.set(key, next[key]);
			}
			last = { ...next };
		}
	};
}
