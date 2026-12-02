// Development-only type stub, so the library type-checks without installing React Native.
// Consumers get the real types from their `react-native` package.
declare module 'react-native' {
	import type { ComponentType } from 'react';
	type Native = ComponentType<Record<string, unknown>>;
	export const ActivityIndicator: Native;
	export const Button: Native;
	export const Image: Native;
	export const ImageBackground: Native;
	export const KeyboardAvoidingView: Native;
	export const Modal: Native;
	export const Pressable: Native;
	export const SafeAreaView: Native;
	export const ScrollView: Native;
	export const StatusBar: Native;
	export const Switch: Native;
	export const Text: Native;
	export const TextInput: Native;
	export const TouchableHighlight: Native;
	export const TouchableOpacity: Native;
	export const TouchableWithoutFeedback: Native;
	export const View: Native;
}
