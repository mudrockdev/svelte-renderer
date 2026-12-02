// Compile-time checks that .svelte imports get real React types (not `any`). Run `tsc`.
import Counter from './Counter.svelte';
import { TodoList } from './TodoList.svelte';

export const valid = [
	<Counter key="a" />,
	<Counter key="b" start={2} onchange={(n: number) => n.toFixed()} />,
	<TodoList key="c" item={(text: string, done: boolean) => `${text} ${done}`} />
];

// @ts-expect-error start is a number
export const wrongPropType = <Counter start="1" />;

// @ts-expect-error unknown prop
export const unknownProp = <Counter nope />;

// @ts-expect-error item is required
export const missingRequired = <TodoList />;

// @ts-expect-error render function arguments are typed: text is a string
export const wrongArgs = <TodoList item={(text: number) => text} />;

// @ts-expect-error onTextChange receives a string
export const wrongCallback = <TodoList item={() => null} onTextChange={(v: number) => v} />;

// @ts-expect-error Counter has no $bindable props, so no on<Prop>Change
export const noBindable = <Counter onStartChange={() => {}} />;
