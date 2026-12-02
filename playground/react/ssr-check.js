// Server-renders the playground through Vite's SSR pipeline, to check the preset's SSR setup
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'warn' });

try {
	const { default: App } = await server.ssrLoadModule('/src/App.tsx');
	console.log(renderToString(createElement(App)));
} finally {
	await server.close();
}
