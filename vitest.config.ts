import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

const RENDERER = '@mudrock/svelte-renderer/renderer';

export default defineConfig({
	plugins: [
		svelte({
			compilerOptions: {
				experimental: { customRenderer: RENDERER }
			},
			// custom renderer components compile to empty functions with `generate: 'server'`,
			// so always use the client build; on the server it runs with the
			// `svelte-custom-renderer` condition
			dynamicCompileOptions: () => ({ generate: 'client' })
		})
	],
	resolve: {
		alias: {
			[RENDERER]: fileURLToPath(new URL('./src/lib/renderer/index.ts', import.meta.url)),
			// what compiled native components import (see compileNative)
			'@mudrock/svelte-renderer/react-native': fileURLToPath(
				new URL('./src/lib/react-native/index.ts', import.meta.url)
			),
			// React Native can't run in Node; tests use DOM stand-ins
			'react-native': fileURLToPath(new URL('./tests/mocks/react-native.ts', import.meta.url))
		}
	},
	test: {
		projects: [
			{
				extends: true,
				resolve: { conditions: ['browser'] },
				test: {
					name: 'dom',
					environment: 'jsdom',
					include: ['tests/**/*.dom.test.ts']
				}
			},
			{
				extends: true,
				ssr: { resolve: { conditions: ['svelte-custom-renderer'] } },
				test: {
					name: 'ssr',
					environment: 'node',
					include: ['tests/**/*.ssr.test.ts', 'tests/**/*.node.test.ts'],
					server: { deps: { inline: [/svelte/] } }
				}
			}
		]
	}
});
