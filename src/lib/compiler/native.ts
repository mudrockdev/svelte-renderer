import { compile } from 'svelte/compiler';
import { analyzeComponent } from './analyze.js';
import { component_name } from './naming.js';
import { createWarningFilter, RENDERER } from './options.js';

export interface CompileNativeOptions {
	dev?: boolean;
	/** Module that exports `toReactNative`. Default: `'@mudrock/svelte-renderer/react-native'` */
	adapter?: string;
}

const DEFAULT_EXPORT = /^export default function (\w+)\(/m;

/**
 * Compiles a `.svelte` file into a module whose default (and named) export is a React Native
 * component, which Svelte components can also render (see `toReactNative`). Used by the Metro
 * transformer, where every importer of a file gets the same module.
 */
export function compileNative(source: string, filename: string, options: CompileNativeOptions = {}): string {
	const always = () => RENDERER;

	const result = compile(source, {
		filename,
		generate: 'client',
		dev: options.dev ?? false,
		css: 'external',
		experimental: { customRenderer: RENDERER },
		warningFilter: createWarningFilter(always)
	});

	for (const warning of result.warnings) {
		console.warn(`[svelte-renderer] ${filename}: ${warning.message}`);
	}

	const match = DEFAULT_EXPORT.exec(result.js.code);
	if (!match) {
		throw new Error(`[svelte-renderer] unexpected compiler output for ${filename}: no default export`);
	}

	const local = match[1];
	const name = component_name(filename);
	const meta = analyzeComponent(source, filename);
	const adapter = options.adapter ?? '@mudrock/svelte-renderer/react-native';

	return [
		result.js.code.replace(DEFAULT_EXPORT, `function ${local}(`),
		`import { toReactNative as $$toReactNative } from ${JSON.stringify(adapter)};`,
		`const $$wrapped = $$toReactNative(${local}, { name: ${JSON.stringify(name)}, meta: ${JSON.stringify(meta)} });`,
		`export default $$wrapped;`,
		local === name ? `export { $$wrapped as ${name} };` : '',
		''
	].join('\n');
}
