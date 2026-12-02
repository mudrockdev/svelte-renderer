import { fileURLToPath } from 'node:url';
import { UPSTREAM_ENV } from './transformer.js';

/** The parts of a Metro config that `withSvelte` changes */
export interface MetroConfigLike {
	transformer?: { babelTransformerPath?: string; [key: string]: unknown };
	resolver?: {
		sourceExts?: readonly string[];
		unstable_conditionNames?: readonly string[];
		unstable_enablePackageExports?: boolean;
		[key: string]: unknown;
	};
	[key: string]: unknown;
}

/** What `withSvelte` guarantees on the returned config */
export interface SvelteMetroConfig {
	transformer: { babelTransformerPath: string; [key: string]: unknown };
	resolver: {
		sourceExts: string[];
		unstable_conditionNames: string[];
		unstable_enablePackageExports: true;
		[key: string]: unknown;
	};
}

const DEFAULT_SOURCE_EXTS = ['js', 'jsx', 'json', 'ts', 'tsx', 'mjs', 'cjs'];
const DEFAULT_CONDITIONS = ['require', 'import', 'react-native'];

/**
 * Adds Svelte support to a Metro config (React Native, Expo):
 *
 * ```js
 * // metro.config.js
 * const { getDefaultConfig } = require('expo/metro-config');
 * const { withSvelte } = require('@mudrock/svelte-renderer/metro');
 * module.exports = withSvelte(getDefaultConfig(__dirname));
 * ```
 *
 * - `.svelte` files are compiled into React Native components (default and named export)
 * - `svelte` resolves to its custom renderer build (`svelte-custom-renderer` condition)
 * - the existing Babel transformer still handles everything, including compiled Svelte output
 */
export function withSvelte<T extends MetroConfigLike>(config: T): Omit<T, 'transformer' | 'resolver'> & SvelteMetroConfig {
	const upstream = config.transformer?.babelTransformerPath;
	// Metro transforms in worker processes, which inherit the environment
	if (upstream) process.env[UPSTREAM_ENV] = upstream;

	const source_exts = config.resolver?.sourceExts ?? DEFAULT_SOURCE_EXTS;
	const conditions = config.resolver?.unstable_conditionNames ?? DEFAULT_CONDITIONS;

	return {
		...config,
		transformer: {
			...config.transformer,
			babelTransformerPath: fileURLToPath(new URL('./transformer.js', import.meta.url))
		},
		resolver: {
			...config.resolver,
			sourceExts: [...new Set([...source_exts, 'svelte'])],
			// first, so that it wins over `default` in svelte's exports
			unstable_conditionNames: [...new Set(['svelte-custom-renderer', ...conditions])],
			unstable_enablePackageExports: true as const
		}
	};
}

export default withSvelte;
