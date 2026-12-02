import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import Counter from './Counter.svelte';
import { TodoList } from './TodoList.svelte';

export default function App() {
	const [log, setLog] = useState<number[]>([]);
	const [draft, setDraft] = useState('');

	return (
		<ScrollView contentContainerStyle={{ padding: 24, paddingTop: 64, gap: 16 }}>
			<Text style={{ fontSize: 20, fontWeight: 'bold' }}>React Native app rendering Svelte</Text>

			<Counter start={1} onchange={(n) => setLog((l) => [...l, n])}>
				<Text>React children inside Svelte</Text>
			</Counter>
			<Text>React saw: {log.join(', ') || 'nothing yet'}</Text>

			<TodoList
				initial={['learn svelte', 'use it in react native']}
				text={draft}
				onTextChange={setDraft}
				item={(text, done) => (
					<Text style={{ textDecorationLine: done ? 'line-through' : 'none' }}>{text}</Text>
				)}
			/>
			<Text>React's draft: {draft}</Text>
		</ScrollView>
	);
}
