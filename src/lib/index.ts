// Framework-agnostic core. Host adapters live in subpaths: `@mudrock/svelte-renderer/react`, …
export { default, renderer } from './renderer/index.js';
export { createInstance, type SvelteInstance } from './core/instance.js';
export { slotSnippet, SLOT_TAG } from './core/slots.js';
export type { AnyComponent } from './core/types.js';
