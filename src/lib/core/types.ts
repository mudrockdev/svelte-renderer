import type { Component } from 'svelte';

/**
 * Any Svelte component. `Component` is contravariant in its props, so `unknown` would reject
 * components with specific props; `any` is the only type that accepts them all.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyComponent = Component<any, any>;

export type Props = Record<string, unknown>;
