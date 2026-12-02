/** HTML/SVG attribute names whose React prop name differs (other than the generic kebab → camel rule) */
const RENAMED: Record<string, string> = {
	class: 'className',
	for: 'htmlFor',
	accesskey: 'accessKey',
	'accept-charset': 'acceptCharset',
	allowfullscreen: 'allowFullScreen',
	autocapitalize: 'autoCapitalize',
	autocomplete: 'autoComplete',
	autofocus: 'autoFocus',
	autoplay: 'autoPlay',
	cellpadding: 'cellPadding',
	cellspacing: 'cellSpacing',
	charset: 'charSet',
	colspan: 'colSpan',
	contenteditable: 'contentEditable',
	controlslist: 'controlsList',
	crossorigin: 'crossOrigin',
	datetime: 'dateTime',
	disablepictureinpicture: 'disablePictureInPicture',
	disableremoteplayback: 'disableRemotePlayback',
	enctype: 'encType',
	enterkeyhint: 'enterKeyHint',
	fetchpriority: 'fetchPriority',
	formaction: 'formAction',
	formenctype: 'formEncType',
	formmethod: 'formMethod',
	formnovalidate: 'formNoValidate',
	formtarget: 'formTarget',
	frameborder: 'frameBorder',
	hreflang: 'hrefLang',
	'http-equiv': 'httpEquiv',
	inputmode: 'inputMode',
	itemid: 'itemID',
	itemprop: 'itemProp',
	itemref: 'itemRef',
	itemscope: 'itemScope',
	itemtype: 'itemType',
	marginheight: 'marginHeight',
	marginwidth: 'marginWidth',
	maxlength: 'maxLength',
	minlength: 'minLength',
	nomodule: 'noModule',
	novalidate: 'noValidate',
	playsinline: 'playsInline',
	popovertarget: 'popoverTarget',
	popovertargetaction: 'popoverTargetAction',
	radiogroup: 'radioGroup',
	readonly: 'readOnly',
	referrerpolicy: 'referrerPolicy',
	rowspan: 'rowSpan',
	spellcheck: 'spellCheck',
	srcdoc: 'srcDoc',
	srclang: 'srcLang',
	srcset: 'srcSet',
	tabindex: 'tabIndex',
	usemap: 'useMap',
	'xlink:actuate': 'xlinkActuate',
	'xlink:arcrole': 'xlinkArcrole',
	'xlink:href': 'xlinkHref',
	'xlink:role': 'xlinkRole',
	'xlink:show': 'xlinkShow',
	'xlink:title': 'xlinkTitle',
	'xlink:type': 'xlinkType',
	'xml:base': 'xmlBase',
	'xml:lang': 'xmlLang',
	'xml:space': 'xmlSpace',
	'xmlns:xlink': 'xmlnsXlink'
};

/** Form elements whose `value`/`checked` are live DOM properties, applied imperatively */
export const FORM_ELEMENTS = new Set(['input', 'textarea', 'select']);

/** Attributes that are applied as DOM properties on form elements instead of re-rendering */
export const PROPERTIES = new Set(['value', 'checked']);

const name_cache = new Map<string, string>();

export function reactPropName(attribute: string): string {
	let name = name_cache.get(attribute);
	if (name !== undefined) return name;

	name = RENAMED[attribute];

	if (name === undefined) {
		// data-* and aria-* stay kebab-case, SVG presentation attributes (stroke-width) become camelCase
		name =
			attribute.includes('-') && !attribute.startsWith('data-') && !attribute.startsWith('aria-')
				? attribute.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())
				: attribute;
	}

	name_cache.set(attribute, name);
	return name;
}

const style_cache = new Map<string, Record<string, string>>();

/** Parses a CSS declaration list (`color: red; --x: 1`) into a React style object */
export function parseStyle(css: string): Record<string, string> {
	let style = style_cache.get(css);
	if (style) return style;

	style = {};

	for (const declaration of split_declarations(css)) {
		const colon = declaration.indexOf(':');
		if (colon === -1) continue;

		const property = declaration.slice(0, colon).trim();
		const value = declaration.slice(colon + 1).trim();
		if (!property) continue;

		style[property.startsWith('--') ? property : style_property(property)] = value;
	}

	if (style_cache.size > 1000) style_cache.clear();
	style_cache.set(css, style);
	return style;
}

function style_property(property: string): string {
	const lower = property.toLowerCase();
	// vendor prefixes: -webkit-x → WebkitX, -ms-x → msX
	const name = lower.startsWith('-ms-') ? lower.slice(1) : lower;
	return name.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
}

/** Splits on `;`, ignoring semicolons inside parentheses and quotes (e.g. `url("a;b")`) */
function split_declarations(css: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote: string | null = null;
	let start = 0;

	for (let i = 0; i < css.length; i++) {
		const char = css[i];

		if (quote) {
			if (char === '\\') i++;
			else if (char === quote) quote = null;
		} else if (char === '"' || char === "'") {
			quote = char;
		} else if (char === '(') {
			depth++;
		} else if (char === ')') {
			depth--;
		} else if (char === ';' && depth === 0) {
			parts.push(css.slice(start, i));
			start = i + 1;
		}
	}

	parts.push(css.slice(start));
	return parts;
}
