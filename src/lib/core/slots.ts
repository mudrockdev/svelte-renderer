import type { Snippet } from 'svelte';
import { slot } from './Slot.svelte';

/** The element name of slot placeholders in the tree */
export const SLOT_TAG = 'svelte-renderer-slot';

type SnippetFunction = (anchor: unknown, ...params: Array<() => unknown>) => void;

const cache = new Map<string, Snippet<unknown[]>>();

/**
 * Returns a snippet that renders a slot placeholder named `name`. Host adapters replace the
 * placeholder with the host content for that name. Snippet arguments are passed along, so
 * render props like `row={(item) => …}` can receive them.
 *
 * Snippets are cached per name, so passing new host content never re-creates the snippet.
 */
export function slotSnippet(name: string): Snippet<unknown[]> {
	let snippet = cache.get(name);
	if (snippet) return snippet;

	const compiled = slot as unknown as SnippetFunction & { __renderer?: unknown };

	const fn: SnippetFunction & { __renderer?: unknown } = (anchor, ...params) =>
		compiled(
			anchor,
			() => name,
			() => params.map((param) => param())
		);

	// Svelte checks that a snippet knows which renderer it belongs to
	fn.__renderer = compiled.__renderer;

	snippet = fn as unknown as Snippet<unknown[]>;
	cache.set(name, snippet);
	return snippet;
}
