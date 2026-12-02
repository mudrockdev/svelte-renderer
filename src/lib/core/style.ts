import { attributeToString } from '../renderer/tree.js';

/** CSS properties that take plain numbers (React/Preact/Solid convention: other numbers get `px`) */
const UNITLESS = new Set([
	'animationIterationCount',
	'aspectRatio',
	'borderImageOutset',
	'borderImageSlice',
	'borderImageWidth',
	'boxFlex',
	'boxFlexGroup',
	'boxOrdinalGroup',
	'columnCount',
	'columns',
	'fillOpacity',
	'flex',
	'flexGrow',
	'flexNegative',
	'flexOrder',
	'flexPositive',
	'flexShrink',
	'floodOpacity',
	'fontWeight',
	'gridArea',
	'gridColumn',
	'gridColumnEnd',
	'gridColumnSpan',
	'gridColumnStart',
	'gridRow',
	'gridRowEnd',
	'gridRowSpan',
	'gridRowStart',
	'lineClamp',
	'lineHeight',
	'opacity',
	'order',
	'orphans',
	'scale',
	'stopOpacity',
	'strokeDasharray',
	'strokeDashoffset',
	'strokeMiterlimit',
	'strokeOpacity',
	'strokeWidth',
	'tabSize',
	'widows',
	'zIndex',
	'zoom'
]);

function css_property(key: string): string {
	if (key.startsWith('--')) return key;
	if (key.includes('-')) return key.toLowerCase();
	// msTransition → -ms-transition, WebkitTransition → -webkit-transition
	const kebab = key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
	return key.startsWith('ms') ? `-${kebab}` : kebab;
}

/** Converts a JSX-style style object (`{ fontSize: 12 }`) to a CSS string (`font-size: 12px`) */
export function styleToString(style: Record<string, unknown>): string {
	let css = '';
	for (const key in style) {
		const value = style[key];
		if (value == null || value === false || value === '') continue;
		const text =
			typeof value === 'number' && value !== 0 && !UNITLESS.has(key) && !key.startsWith('--')
				? `${value}px`
				: attributeToString(value);
		css += `${css ? ' ' : ''}${css_property(key)}: ${text};`;
	}
	return css;
}

/** `value` → `onValueChange`, the callback for writes to a `$bindable` prop */
export function changeCallbackName(prop: string): string {
	return `on${prop.charAt(0).toUpperCase()}${prop.slice(1)}Change`;
}
