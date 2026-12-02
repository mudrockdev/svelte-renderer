import type { ReactNode, Ref } from 'react';
import {
	ActivityIndicator,
	Button,
	Image,
	ImageBackground,
	KeyboardAvoidingView,
	Modal,
	Pressable,
	SafeAreaView,
	ScrollView,
	StatusBar,
	Switch,
	Text,
	TextInput,
	TouchableHighlight,
	TouchableOpacity,
	TouchableWithoutFeedback,
	View
} from 'react-native';
import type { Component } from 'svelte';
import renderer from '../renderer/index.js';
import { isTreeNode } from '../renderer/tree.js';
import type { AnyComponent, Props } from '../core/types.js';
import {
	EMPTY_META,
	useSvelte,
	type Capitalized,
	type ReactHost,
	type ReactProp,
	type ToReactOptions
} from '../react/bridge.js';
import { createNativeConverter, type ComponentMap } from './convert.js';

export { eventPropName, parseNativeStyle, type ComponentMap } from './convert.js';

/**
 * The renderer is the default export, so that this module can be used as a custom renderer:
 * `<svelte:options customRenderer="@mudrock/svelte-renderer/react-native" />`
 */
export default renderer;

/**
 * Element names → React Native components. Native names (`<view>`, `<scroll-view>`) and HTML names
 * (`<div>`, `<span>`, `<button>`, `<input>`) both work, so the same component can target web and
 * native.
 */
const components: ComponentMap = {
	view: View,
	text: Text,
	image: Image,
	imagebackground: ImageBackground,
	scrollview: ScrollView,
	textinput: TextInput,
	pressable: Pressable,
	touchableopacity: TouchableOpacity,
	touchablehighlight: TouchableHighlight,
	touchablewithoutfeedback: TouchableWithoutFeedback,
	switch: Switch,
	activityindicator: ActivityIndicator,
	safeareaview: SafeAreaView,
	keyboardavoidingview: KeyboardAvoidingView,
	modal: Modal,
	statusbar: StatusBar,
	'native-button': Button,

	// HTML names
	div: View,
	section: View,
	article: View,
	header: View,
	footer: View,
	main: View,
	nav: View,
	form: View,
	ul: View,
	ol: View,
	li: View,
	span: Text,
	p: Text,
	h1: Text,
	h2: Text,
	h3: Text,
	h4: Text,
	h5: Text,
	h6: Text,
	label: Text,
	strong: Text,
	em: Text,
	b: Text,
	i: Text,
	small: Text,
	a: Text,
	img: Image,
	input: TextInput,
	textarea: TextInput,
	button: Pressable
};

// kebab-case aliases: <scroll-view>, <text-input>, …
const KEBAB: Record<string, string> = {
	'image-background': 'imagebackground',
	'scroll-view': 'scrollview',
	'text-input': 'textinput',
	'touchable-opacity': 'touchableopacity',
	'touchable-highlight': 'touchablehighlight',
	'touchable-without-feedback': 'touchablewithoutfeedback',
	'activity-indicator': 'activityindicator',
	'safe-area-view': 'safeareaview',
	'keyboard-avoiding-view': 'keyboardavoidingview',
	'status-bar': 'statusbar'
};
for (const [kebab, name] of Object.entries(KEBAB)) components[kebab] = components[name];

/**
 * Registers components for element names, e.g. `registerComponents({ 'map-view': MapView })`
 * lets Svelte components use `<map-view>`.
 */
export function registerComponents(map: ComponentMap): void {
	for (const [name, component] of Object.entries(map)) components[name.toLowerCase()] = component;
}

const converter = createNativeConverter(components);
const NATIVE: ReactHost = { render: (root) => converter.render(root), props: 'native' };

/** The React Native props of a Svelte component with props `P` and `$bindable` props `Bindings` */
export type NativeProps<P, Bindings extends keyof P | '' = ''> = {
	// `$$events`/`$$slots` are internal props of components typed in legacy mode
	[K in keyof P as K extends `$$${string}` ? never : K]: ReactProp<P[K]>;
} & {
	[K in Exclude<Bindings, ''> as `on${Capitalized<K>}Change`]?: (
		value: Exclude<P[K & keyof P], undefined>
	) => void;
};

/** A wrapped component: a React component that is still usable as a Svelte component */
export type NativeComponent<P, Exports = Record<string, unknown>, Bindings extends keyof P | '' = ''> = (
	props: NativeProps<P, Bindings> & { ref?: Ref<Exports> }
) => ReactNode;

/** The React Native component type for a Svelte component type (used by generated declarations) */
export type ReactNativeComponentOf<C> =
	C extends Component<infer P, infer Exports, infer Bindings>
		? NativeComponent<P, Exports, Bindings & (keyof P | '')>
		: never;

/**
 * Wraps a Svelte component (compiled with this renderer) as a React Native component.
 *
 * The result works in both directions: React calls it with props and gets native elements,
 * Svelte calls it with an anchor and gets the original component. So the bundler can give every
 * importer of a `.svelte` file the same module (Metro has no virtual modules).
 *
 * Requires React 19 (`ref` is a regular prop), i.e. React Native 0.78 or later.
 */
export function toReactNative<C extends AnyComponent>(
	component: C,
	options: ToReactOptions = {}
): ReactNativeComponentOf<C> {
	const meta = options.meta ?? EMPTY_META;
	const svelte = component as unknown as (...args: unknown[]) => unknown;
	const name = options.name ?? (component.name || 'Component');

	function Wrapped(this: unknown, first: unknown, ...rest: unknown[]): unknown {
		// rendered by a Svelte component: `Component(anchor, props)`
		if (isTreeNode(first)) return svelte.call(this, first, ...rest);

		// rendered by React: `Component(props)`
		const { ref, ...props } = first as Props;
		return useSvelte(component, meta, props, ref as Ref<unknown> | undefined, NATIVE);
	}

	Object.defineProperty(Wrapped, 'name', { value: name });
	(Wrapped as { displayName?: string }).displayName = `Svelte(${name})`;
	// also callable as the Svelte component at runtime (see above); typed for React, since Svelte
	// files get their types from Svelte's own tooling
	return Wrapped as unknown as ReactNativeComponentOf<C>;
}
