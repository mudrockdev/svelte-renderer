import { useState } from 'react';
import Counter from './Counter.svelte';
import { TodoList } from './TodoList.svelte';

export default function App() {
	const [log, setLog] = useState<number[]>([]);
	const [draft, setDraft] = useState('');

	return (
		<main>
			<h1>React app rendering Svelte</h1>
			<Counter start={1} onchange={(n) => setLog((l) => [...l, n])}>
				<em>React children inside Svelte</em>
			</Counter>
			<p>React saw: {log.join(', ') || 'nothing yet'}</p>
			<TodoList
				initial={['learn svelte', 'use it in react']}
				text={draft}
				onTextChange={setDraft}
				item={(text, done) => (
					<span style={{ textDecoration: done ? 'line-through' : 'none' }}>{text}</span>
				)}
			/>
			<p>React's draft: {draft}</p>
		</main>
	);
}
