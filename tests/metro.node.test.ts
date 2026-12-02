import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { withSvelte } from '../src/lib/metro/index.js';
import { transform, UPSTREAM_ENV } from '../src/lib/metro/transformer.js';

const fixtures = `${process.cwd()}/tests/fixtures`;

describe('withSvelte', () => {
	it('adds .svelte, the resolve condition and the transformer', () => {
		const config = withSvelte({
			transformer: { babelTransformerPath: '/upstream.js', other: 1 },
			resolver: { sourceExts: ['js', 'ts'], unstable_conditionNames: ['react-native', 'import'] }
		});

		expect(config.resolver?.sourceExts).toEqual(['js', 'ts', 'svelte']);
		expect(config.resolver?.unstable_conditionNames).toEqual(['svelte-custom-renderer', 'react-native', 'import']);
		expect(config.resolver?.unstable_enablePackageExports).toBe(true);
		expect(config.transformer?.babelTransformerPath).toMatch(/metro[/\\]transformer\.(ts|js)$/);
		expect(config.transformer?.other).toBe(1);
		expect(process.env[UPSTREAM_ENV]).toBe('/upstream.js');
	});
});

describe('transformer', () => {
	it('compiles .svelte files and passes everything to the upstream transformer', () => {
		process.env[UPSTREAM_ENV] = `${process.cwd()}/tests/mocks/babel-transformer.cjs`;
		const options = { dev: true, projectRoot: process.cwd() };

		const js = transform({ filename: 'a.js', src: 'const a = 1;', options }) as { src: string };
		expect(js.src).toBe('const a = 1;');

		const file = `${fixtures}/NativeCounter.svelte`;
		const svelte = transform({ filename: file, src: readFileSync(file, 'utf-8'), options }) as {
			upstream: boolean;
			src: string;
		};
		expect(svelte.upstream).toBe(true);
		expect(svelte.src).toContain('$$toReactNative(NativeCounter');
		expect(svelte.src).toContain('export default $$wrapped;');
		expect(svelte.src).toContain('export { $$wrapped as NativeCounter };');
		expect(svelte.src).not.toMatch(/^export default function/m);
	});
});
