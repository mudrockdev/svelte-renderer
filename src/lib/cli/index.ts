#!/usr/bin/env node
import { watch } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { generateTypes } from '../compiler/types.js';

const USAGE = `Usage: svelte-renderer types [--target react|react-native] [--root <dir>] [--src <dir>] [--out-dir <dir>] [--watch]

Generates framework types for .svelte imports. Add this to tsconfig.json:
  "compilerOptions": { "rootDirs": [".", "./.svelte-renderer/types"] }`;

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: {
		target: { type: 'string' },
		root: { type: 'string' },
		src: { type: 'string' },
		'out-dir': { type: 'string' },
		watch: { type: 'boolean', short: 'w' },
		help: { type: 'boolean', short: 'h' }
	}
});

if (values.help || positionals[0] !== 'types') {
	console.log(USAGE);
	process.exit(values.help ? 0 : 1);
}

const target = values.target ?? 'react';
if (target !== 'react' && target !== 'react-native') {
	console.error(`Unknown target: ${target}\n\n${USAGE}`);
	process.exit(1);
}

const options = { target, root: values.root, src: values.src, outDir: values['out-dir'] } as const;

async function run() {
	const started = performance.now();
	const files = await generateTypes(options);
	console.log(`[svelte-renderer] types for ${files.length} components (${Math.round(performance.now() - started)}ms)`);
}

await run();

if (values.watch) {
	const src = path.resolve(values.root ?? '.', values.src ?? 'src');
	let timer: ReturnType<typeof setTimeout> | undefined;
	watch(src, { recursive: true }, (_, file) => {
		if (!file?.endsWith('.svelte')) return;
		clearTimeout(timer);
		timer = setTimeout(() => void run(), 100);
	});
}
