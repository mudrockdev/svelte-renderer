import react from '@vitejs/plugin-react';
import { svelteRenderer } from '@mudrock/svelte-renderer/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [react(), svelteRenderer()]
});
