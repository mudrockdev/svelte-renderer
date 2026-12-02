import { parse, type AST } from 'svelte/compiler';

/**
 * What a host adapter needs to know about a component's API to make it behave like a native
 * component of that framework. Extracted at build time from the component's source.
 */
export interface ComponentMeta {
	/** Props rendered with `{@render prop(...)}` or typed as `Snippet` */
	snippets: string[];
	/** Props declared with `$bindable()` */
	bindables: string[];
	/** Functions and values exported from the instance script (available through `ref`) */
	exports: string[];
}

type Node = { type: string; [key: string]: unknown };

const is_node = (value: unknown): value is Node =>
	typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

function walk(node: unknown, visit: (node: Node) => void): void {
	if (Array.isArray(node)) {
		for (const child of node) walk(child, visit);
		return;
	}
	if (!is_node(node)) return;
	visit(node);
	for (const key in node) {
		if (key !== 'parent' && key !== 'metadata') walk(node[key], visit);
	}
}

function identifier_name(node: unknown): string | undefined {
	return is_node(node) && node.type === 'Identifier' ? (node.name as string) : undefined;
}

/** `Snippet`, `Snippet<[T]>`, `Snippet | undefined`, `import('svelte').Snippet` */
function is_snippet_type(type: unknown): boolean {
	if (!is_node(type)) return false;
	if (type.type === 'TSUnionType') return (type.types as unknown[]).some(is_snippet_type);
	if (type.type === 'TSTypeReference') {
		const name = type.typeName;
		if (identifier_name(name) === 'Snippet') return true;
		if (is_node(name) && name.type === 'TSQualifiedName') return identifier_name(name.right) === 'Snippet';
	}
	if (type.type === 'TSImportType') return identifier_name(type.qualifier) === 'Snippet';
	return false;
}

/** Member names typed as snippets in a type literal, interface or (local) type reference */
function snippet_members(type: unknown, declarations: Map<string, Node>, seen = new Set<string>()): string[] {
	if (!is_node(type)) return [];

	if (type.type === 'TSTypeReference') {
		const name = identifier_name(type.typeName);
		const declaration = name ? declarations.get(name) : undefined;
		if (!name || !declaration || seen.has(name)) return [];
		seen.add(name);
		const body =
			declaration.type === 'TSInterfaceDeclaration'
				? { type: 'TSTypeLiteral', members: (declaration.body as Node).body }
				: declaration.typeAnnotation;
		const inherited = ((declaration.extends as Node[] | undefined) ?? []).flatMap((heritage) =>
			snippet_members({ type: 'TSTypeReference', typeName: heritage.expression }, declarations, seen)
		);
		return [...inherited, ...snippet_members(body, declarations, seen)];
	}

	if (type.type === 'TSIntersectionType') {
		return (type.types as unknown[]).flatMap((t) => snippet_members(t, declarations, seen));
	}

	if (type.type === 'TSTypeLiteral') {
		const names: string[] = [];
		for (const member of type.members as Node[]) {
			if (member.type !== 'TSPropertySignature') continue;
			const name = identifier_name(member.key) ?? (member.key as { value?: string }).value;
			if (name && is_snippet_type((member.typeAnnotation as Node | undefined)?.typeAnnotation)) {
				names.push(name);
			}
		}
		return names;
	}

	return [];
}

/** Analyzes a component's source. Never throws: unparseable components get empty metadata. */
export function analyzeComponent(source: string, filename?: string): ComponentMeta {
	const meta: ComponentMeta = { snippets: [], bindables: [], exports: [] };

	let ast: AST.Root;
	try {
		ast = parse(source, { modern: true, filename });
	} catch {
		return meta;
	}

	const instance = ast.instance?.content as unknown as { body: Node[] } | undefined;
	const module = ast.module?.content as unknown as { body: Node[] } | undefined;
	const statements = [...(module?.body ?? []), ...(instance?.body ?? [])];

	// type declarations, for `let { … }: Props = $props()`
	const declarations = new Map<string, Node>();
	for (let statement of statements) {
		if (statement.type === 'ExportNamedDeclaration' && is_node(statement.declaration)) {
			statement = statement.declaration;
		}
		if (statement.type === 'TSInterfaceDeclaration' || statement.type === 'TSTypeAliasDeclaration') {
			const name = identifier_name(statement.id);
			if (name) declarations.set(name, statement);
		}
	}

	/** local variable name → prop name */
	const locals = new Map<string, string>();
	const snippets = new Set<string>();
	const bindables = new Set<string>();

	for (const statement of instance?.body ?? []) {
		if (statement.type === 'ExportNamedDeclaration') {
			const declaration = statement.declaration;
			if (is_node(declaration)) {
				const name = identifier_name(declaration.id);
				if (name) meta.exports.push(name);
				if (declaration.type === 'VariableDeclaration') {
					for (const d of declaration.declarations as Node[]) {
						const n = identifier_name(d.id);
						if (n) meta.exports.push(n);
					}
				}
			}
			for (const specifier of (statement.specifiers as Node[] | undefined) ?? []) {
				const name = identifier_name(specifier.exported);
				if (name) meta.exports.push(name);
			}
			continue;
		}

		if (statement.type !== 'VariableDeclaration') continue;

		for (const declarator of statement.declarations as Node[]) {
			const init = declarator.init;
			if (!is_node(init) || init.type !== 'CallExpression' || identifier_name(init.callee) !== '$props') {
				continue;
			}

			const pattern = declarator.id as Node;
			if (pattern.type !== 'ObjectPattern') continue;

			for (const property of pattern.properties as Node[]) {
				if (property.type !== 'Property') continue;
				const prop = identifier_name(property.key) ?? (property.key as { value?: string }).value;
				if (!prop) continue;

				let value = property.value as Node;
				if (value.type === 'AssignmentPattern') {
					const right = value.right;
					if (is_node(right) && right.type === 'CallExpression' && identifier_name(right.callee) === '$bindable') {
						bindables.add(prop);
					}
					value = value.left as Node;
				}

				const local = identifier_name(value);
				if (local) locals.set(local, prop);
			}

			const annotation = (pattern.typeAnnotation as Node | undefined)?.typeAnnotation;
			for (const name of snippet_members(annotation, declarations)) snippets.add(name);
		}
	}

	// `{@render header()}` / `{@render row?.(item)}`
	walk(ast.fragment, (node) => {
		if (node.type !== 'RenderTag') return;
		let expression = node.expression as Node;
		if (expression.type === 'ChainExpression') expression = expression.expression as Node;
		const local = identifier_name(expression.callee);
		const prop = local && locals.get(local);
		if (prop) snippets.add(prop);
	});

	meta.snippets = [...snippets];
	meta.bindables = [...bindables];
	return meta;
}
