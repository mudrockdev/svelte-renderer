import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte, type Options } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { analyzeComponent } from '../compiler/analyze.js';
import { component_name } from '../compiler/naming.js';
import {
	createWarningFilter,
	defaultCustomRenderer,
	type CustomRendererOption
} from '../compiler/options.js';
import { generateTypes, type GenerateTypesOptions } from '../compiler/types.js';

const WRAPPER_PREFIX = '\0svelte-renderer-wrap:';
/** So that the Svelte plugin doesn't treat the wrapper module as a `.svelte` file */
const WRAPPER_SUFFIX = '.wrapper.js';

/** This library's own files (`dist/`), whose `.svelte` imports must not be wrapped */
const OWN_DIR = realpathSync(fileURLToPath(new URL('..', import.meta.url)));

export interface SvelteRendererOptions extends Partial<Options> {
	/** The framework that imports `.svelte` files. Default: `'react'` */
	target?: 'react';
	/**
	 * Which components are compiled with the custom renderer. Default: every `.svelte` file
	 * outside `node_modules`, plus this library's own components.
	 * Return `null` to compile a component for the DOM instead.
	 */
	customRenderer?: CustomRendererOption;
	/**
	 * Generates framework types for `.svelte` imports (see `generateTypes`).
	 * Default: enabled when the project has a tsconfig.json.
	 */
	types?: boolean | Omit<GenerateTypesOptions, 'target'>;
}

const ADAPTERS = { react: { module: '@mudrock/svelte-renderer/react', wrap: 'toReact' } } as const;

/**
 * Vite plugins that compile `.svelte` files with the svelte-renderer custom renderer, and turn
 * `.svelte` imports from framework files (`.jsx`, `.tsx`, …) into components of that framework.
 */
export function svelteRenderer(options: SvelteRendererOptions = {}): Plugin[] {
	const {
		target = 'react',
		customRenderer = defaultCustomRenderer,
		types,
		...svelte_options
	} = options;
	const adapter = ADAPTERS[target];

	let root = process.cwd();
	let types_enabled = false;
	let types_options: GenerateTypesOptions = {};
	let pending: Promise<unknown> | null = null;
	let queued = false;

	/** Regenerates types, coalescing changes that arrive while a run is in progress */
	function regenerate_types(): Promise<unknown> {
		if (!types_enabled) return Promise.resolve();
		if (pending) {
			queued = true;
			return pending;
		}
		pending = generateTypes({ ...types_options, root, target })
			.catch((error: unknown) => {
				console.warn('[svelte-renderer] failed to generate types:', error);
			})
			.finally(() => {
				pending = null;
				if (queued) {
					queued = false;
					void regenerate_types();
				}
			});
		return pending;
	}

	return [
		...svelte({
			...svelte_options,
			compilerOptions: {
				...svelte_options.compilerOptions,
				experimental: { ...svelte_options.compilerOptions?.experimental, customRenderer },
				warningFilter: createWarningFilter(customRenderer, svelte_options.compilerOptions?.warningFilter)
			},
			// Custom renderer components compile to empty functions with `generate: 'server'`. The
			// client build runs on the server too, thanks to the `svelte-custom-renderer` condition.
			dynamicCompileOptions: async (args) => ({
				...(await svelte_options.dynamicCompileOptions?.(args)),
				generate: 'client'
			})
		}),
		{
			name: 'svelte-renderer:types',
			configResolved(config) {
				root = config.root;
				types_enabled = types === undefined ? existsSync(path.join(root, 'tsconfig.json')) : types !== false;
				types_options = typeof types === 'object' ? types : {};
			},
			async buildStart() {
				// once per build, not once per Vite environment
				if (this.environment.name === 'client' || this.environment.config.consumer === 'client') {
					await regenerate_types();
				}
			},
			configureServer(server) {
				const on_change = (file: string) => {
					if (file.endsWith('.svelte')) void regenerate_types();
				};
				server.watcher.on('add', on_change);
				server.watcher.on('change', on_change);
				server.watcher.on('unlink', on_change);
			}
		},
		{
			name: 'svelte-renderer:config',
			config: () => ({
				ssr: {
					resolve: { conditions: ['svelte-custom-renderer'], externalConditions: ['svelte-custom-renderer'] },
					// Vite must resolve these itself, with the condition above
					noExternal: ['svelte', '@mudrock/svelte-renderer']
				}
			})
		},
		{
			name: 'svelte-renderer:wrap',
			enforce: 'pre',
			async resolveId(source, importer, resolve_options) {
				if (!importer || importer.startsWith(WRAPPER_PREFIX)) return;
				if (!/\.svelte$/.test(source)) return;
				// Svelte importing Svelte stays Svelte
				if (/\.svelte($|\?)/.test(importer)) return;
				if (is_inside(importer, OWN_DIR)) return;

				const resolved = await this.resolve(source, importer, { ...resolve_options, skipSelf: true });
				if (!resolved || resolved.external) return;
				return WRAPPER_PREFIX + resolved.id + WRAPPER_SUFFIX;
			},
			load(id) {
				if (!id.startsWith(WRAPPER_PREFIX)) return;
				const file = id.slice(WRAPPER_PREFIX.length, -WRAPPER_SUFFIX.length);
				const name = component_name(file);
				const path_only = file.split('?')[0];

				// the wrapper depends on the component's API (snippet props etc.)
				this.addWatchFile(path_only);
				const meta = analyzeComponent(readFileSync(path_only, 'utf-8'), path_only);

				return [
					`import Component from ${JSON.stringify(file)};`,
					`import { ${adapter.wrap} } from ${JSON.stringify(adapter.module)};`,
					`const ${name} = ${adapter.wrap}(Component, { name: ${JSON.stringify(name)}, meta: ${JSON.stringify(meta)} });`,
					`export default ${name};`,
					`export { ${name} };`
				].join('\n');
			}
		}
	];
}

function is_inside(file: string, dir: string): boolean {
	let real = file;
	try {
		real = realpathSync(file.split('?')[0]);
	} catch {
		// virtual modules
	}
	const relative = path.relative(dir, real);
	return !relative.startsWith('..') && !path.isAbsolute(relative);
}

export default svelteRenderer;
