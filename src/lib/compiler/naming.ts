import path from 'node:path';

/** `my-button.svelte` → `MyButton`: the named export and display name of a wrapped component */
export function component_name(file: string): string {
	const base = path
		.basename(file.split('?')[0], '.svelte')
		.replace(/[^a-zA-Z0-9]+(.)?/g, (_, char?: string) => (char ? char.toUpperCase() : ''));
	const name = base.charAt(0).toUpperCase() + base.slice(1);
	return /^[A-Za-z_$]/.test(name) ? name : `Svelte${name}`;
}
