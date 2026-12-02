import type { Warning } from 'svelte/compiler';

/** The custom renderer module that components are compiled against */
export const RENDERER = '@mudrock/svelte-renderer/renderer';

export type CustomRendererOption = (options: { filename: string }) => string | null;

/**
 * Default: every `.svelte` file outside `node_modules` uses the renderer, plus this library's own
 * components. Other dependencies are compiled for the DOM.
 */
export const defaultCustomRenderer: CustomRendererOption = ({ filename }) => {
	const in_node_modules = filename.split(/[/\\]/).includes('node_modules');
	const is_own = /[/\\]@mudrock[/\\]svelte-renderer[/\\]/.test(filename);
	return !in_node_modules || is_own ? RENDERER : null;
};

/**
 * Hides warnings that only apply to HTML output. `<view />` is "ambiguous" only for HTML parsers;
 * components compiled with the renderer never produce HTML that a browser parses.
 */
export function createWarningFilter(
	customRenderer: CustomRendererOption,
	userFilter?: (warning: Warning) => boolean
): (warning: Warning) => boolean {
	return (warning) => {
		if (
			warning.code === 'element_invalid_self_closing_tag' &&
			warning.filename &&
			customRenderer({ filename: warning.filename }) !== null
		) {
			return false;
		}
		return userFilter ? userFilter(warning) : true;
	};
}
