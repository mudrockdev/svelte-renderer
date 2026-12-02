/**
 * Metro transformer: compiles `.svelte` files into React Native components, then passes everything
 * to the project's own Babel transformer. Installed by `withSvelte()`.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { compileNative } from '../compiler/native.js';

export const UPSTREAM_ENV = 'SVELTE_RENDERER_UPSTREAM_TRANSFORMER';

/** The parts of Metro's Babel transformer interface that are used here */
export interface BabelTransformerArgs {
	filename: string;
	src: string;
	options: { dev?: boolean; projectRoot?: string; [key: string]: unknown };
	plugins?: unknown;
}

export interface BabelTransformer {
	transform(args: BabelTransformerArgs): unknown;
	getCacheKey?(): string;
}

const DEFAULT_UPSTREAMS = ['@expo/metro-config/babel-transformer', '@react-native/metro-babel-transformer'];

let upstream: BabelTransformer | undefined;

function load_upstream(project_root: string): BabelTransformer {
	if (upstream) return upstream;

	const require = createRequire(path.join(project_root, 'package.json'));
	const configured = process.env[UPSTREAM_ENV];

	for (const candidate of configured ? [configured] : DEFAULT_UPSTREAMS) {
		try {
			upstream = require(candidate) as BabelTransformer;
			return upstream;
		} catch (error) {
			if (configured) throw error;
		}
	}

	throw new Error(
		`[svelte-renderer] could not find a Babel transformer (${DEFAULT_UPSTREAMS.join(', ')}). ` +
			`Set transformer.babelTransformerPath in your Metro config before calling withSvelte().`
	);
}

export function transform(args: BabelTransformerArgs): unknown {
	const root = args.options.projectRoot ?? process.cwd();
	const babel = load_upstream(root);

	if (!args.filename.endsWith('.svelte')) return babel.transform(args);

	const src = compileNative(args.src, args.filename, { dev: args.options.dev });
	return babel.transform({ ...args, src });
}

export function getCacheKey(): string {
	// the compiled output depends on this library's version and on the upstream transformer
	return ['@mudrock/svelte-renderer', load_upstream(process.cwd()).getCacheKey?.() ?? ''].join(':');
}
