// Minimal stand-ins for React Native components, rendered as DOM so tests can run in jsdom.
// Each renders a `data-rn` attribute with the component name; `onPress` is triggered by clicks.
import { createElement, type ReactNode } from 'react';

type Props = Record<string, unknown> & { children?: ReactNode };

function native(name: string, tag: string) {
	function Native({ children, onPress, onChangeText, style, value, ...rest }: Props) {
		const props: Record<string, unknown> = { 'data-rn': name };
		for (const [key, v] of Object.entries(rest)) {
			// expose primitive props as data attributes for assertions
			if (typeof v !== 'function' && typeof v !== 'object') props[`data-${key.toLowerCase()}`] = typeof v === 'string' ? v : JSON.stringify(v);
		}
		if (style) props['data-style'] = JSON.stringify(style);
		if (onPress) props.onClick = onPress;
		if (tag === 'input') {
			props.value = value ?? '';
			props.onChange = (e: { target: { value: string } }) =>
				(onChangeText as ((text: string) => void) | undefined)?.(e.target.value);
		}
		return createElement(tag, props, tag === 'input' ? undefined : children);
	}
	Native.displayName = name;
	return Native;
}

export const View = native('View', 'div');
export const Text = native('Text', 'span');
export const Image = native('Image', 'img');
export const ImageBackground = native('ImageBackground', 'div');
export const ScrollView = native('ScrollView', 'div');
export const TextInput = native('TextInput', 'input');
export const Pressable = native('Pressable', 'button');
export const TouchableOpacity = native('TouchableOpacity', 'button');
export const TouchableHighlight = native('TouchableHighlight', 'button');
export const TouchableWithoutFeedback = native('TouchableWithoutFeedback', 'div');
export const Button = native('Button', 'button');
export const Switch = native('Switch', 'input');
export const ActivityIndicator = native('ActivityIndicator', 'div');
export const SafeAreaView = native('SafeAreaView', 'div');
export const KeyboardAvoidingView = native('KeyboardAvoidingView', 'div');
export const Modal = native('Modal', 'div');
export const StatusBar = native('StatusBar', 'div');
