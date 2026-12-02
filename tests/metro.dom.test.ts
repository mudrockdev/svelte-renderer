import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement as h, type ComponentType } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { compileNative } from '../src/lib/compiler/native.js';

const fixtures = `${process.cwd()}/tests/fixtures`;
const generated = `${process.cwd()}/tests/.generated`;

afterEach(cleanup);

describe('compiled components (the Metro pipeline without Babel)', () => {
	let NativeCounter: ComponentType<Record<string, unknown>>;
	let NativeParent: ComponentType<Record<string, unknown>>;

	beforeAll(async () => {
		mkdirSync(generated, { recursive: true });
		for (const name of ['NativeCounter', 'NativeParent']) {
			const file = `${fixtures}/${name}.svelte`;
			const code = compileNative(readFileSync(file, 'utf-8'), file, { dev: true })
				// under Metro, './NativeCounter.svelte' resolves to its compiled module
				.replace("'./NativeCounter.svelte'", "'./NativeCounter.js'");
			writeFileSync(`${generated}/${name}.js`, code);
		}
		NativeCounter = ((await import(`${generated}/NativeCounter.js`)) as { default: typeof NativeCounter }).default;
		NativeParent = ((await import(`${generated}/NativeParent.js`)) as { NativeParent: typeof NativeParent })
			.NativeParent;
	});

	it('is a React component with build-time metadata (plain render functions, $bindable)', async () => {
		const changes: string[] = [];
		const { container } = render(
			h(
				NativeCounter,
				{ label: 'n', text: '', onTextChange: (text: string) => changes.push(text) },
				h('i', null, 'kid')
			)
		);

		fireEvent.click(container.querySelector('[data-rn="Pressable"]')!);
		await act(async () => {});
		expect(container.querySelector('[data-rn="Text"]')?.textContent).toBe('n: 1');

		fireEvent.change(container.querySelector('input')!, { target: { value: 'abc' } });
		await act(async () => {});
		expect(changes).toEqual(['abc']);
		expect(container.querySelector('i')?.textContent).toBe('kid');
	});

	it('works when imported by another compiled Svelte component', async () => {
		const { container } = render(h(NativeParent, {}));
		const texts = [...container.querySelectorAll('[data-rn="Text"]')].map((el) => el.textContent);
		expect(texts[0]).toBe('parent');
		expect(texts[1]).toBe('nested: 0');

		const [add] = container.querySelectorAll('[data-rn="Pressable"]');
		fireEvent.click(add);
		await act(async () => {});
		expect(container.querySelectorAll('[data-rn="Text"]')[1].textContent).toBe('nested: 1');
	});
});
