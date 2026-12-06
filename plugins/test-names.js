// The header of a test, `it('name', async() => {`, has to fit on one line, so
// the formatter never breaks it, and tests are written with `it`, never `test`.
// Only the `it` and `test` imported from `node:test` are checked.

const DEFAULT_MAX = 80
const DEFAULT_TAB_WIDTH = 2
const TEST_MODULES = new Set(['node:test', 'test'])

// `it('name', async() => {`: the call up to the opening of the callback's body,
// as it reads when laid out flat
function flatHeader(call, source) {
	const callback = call.arguments.find(({ type }) =>
		type === 'ArrowFunctionExpression' || type === 'FunctionExpression'
	)
	const { body } = callback || {}
	const end = !body
		? call.end
		: body.type === 'BlockStatement'
			? body.start + 1
			: body.start
	return source
		.slice(call.start, end)
		.trimEnd()
		.replace(
			/([(,])?\s*\n\s*/g,
			(_, previous) => (previous || '') + (previous === '(' ? '' : ' ')
		)
}

// columns taken by what precedes the call on its line
function columnOf(call, source, tabWidth) {
	const lineStart = source.lastIndexOf('\n', call.start - 1) + 1
	let column = 0
	for(const char of source.slice(lineStart, call.start)) {
		column += char === '\t' ? tabWidth : 1
	}

	return column
}

// `it`, `it.skip(…)`, `test.only(…)`: the identifier the call starts from
function calleeIdentifier({ callee }) {
	const base = callee.type === 'MemberExpression' ? callee.object : callee
	return base.type === 'Identifier' ? base : undefined
}

// `import test from 'node:test'` is the default export, `test`
function exportedName(specifier) {
	return specifier.type === 'ImportDefaultSpecifier'
		? 'test'
		: specifier.imported.name
}

// local names of what `node:test` exports, by exported name
function importedNames(program) {
	const names = new Map()
	for(const declaration of program.body) {
		if(
			declaration.type !== 'ImportDeclaration'
			|| declaration.importKind === 'type'
			|| !TEST_MODULES.has(declaration.source.value)
		) {
			continue
		}

		for(const specifier of declaration.specifiers) {
			if(specifier.type !== 'ImportNamespaceSpecifier') {
				names.set(specifier.local.name, specifier)
			}
		}
	}

	return names
}

const fitsLine = {
	meta: {
		type: 'suggestion',
		docs: {
			description: "Keep the header of a test, `it('name', async() => {`, "
				+ 'on one line'
		},
		schema: [
			{
				type: 'object',
				properties: {
					max: { type: 'integer', minimum: 1 },
					tabWidth: { type: 'integer', minimum: 1 }
				},
				additionalProperties: false
			}
		],
		messages: {
			tooWide: 'Test header is {{width}} columns; keep it to {{max}} or '
				+ 'fewer.'
		}
	},
	create(context) {
		const { max = DEFAULT_MAX, tabWidth = DEFAULT_TAB_WIDTH }
			= context.options[0] || {}
		const { sourceCode } = context
		let imported = new Map()
		return {
			Program(program) {
				imported = importedNames(program)
			},
			CallExpression(node) {
				const base = calleeIdentifier(node)
				const [title] = node.arguments
				if(!base || !title || !imported.has(base.name)) {
					return
				}

				const exported = exportedName(imported.get(base.name))
				if(exported !== 'it' && exported !== 'test') {
					return
				}

				const source = sourceCode.text
				const width
					= columnOf(node, source, tabWidth) + flatHeader(node, source).length
				if(width > max) {
					context
						.report({ node: title, messageId: 'tooWide', data: { width, max } })
				}
			}
		}
	}
}

const preferIt = {
	meta: {
		type: 'suggestion',
		docs: { description: 'Use `it` instead of `test` from `node:test`' },
		fixable: 'code',
		schema: [],
		messages: { useIt: 'Use `it` instead of `test`.' }
	},
	create(context) {
		const { sourceCode } = context
		return { ImportSpecifier: check, ImportDefaultSpecifier: check }

		function check(specifier) {
			const { parent, local } = specifier
			if(
				exportedName(specifier) !== 'test'
				|| local.name === 'it'
				|| parent.importKind === 'type'
				|| !TEST_MODULES.has(parent.source.value)
			) {
				return
			}

			context.report({
				node: specifier,
				messageId: 'useIt',
				fix: fixer => rename(fixer, specifier)
			})
		}

		// `test, { describe }` is `{ it, describe }`, or `{ describe, it }` when
		// `it` is imported already; a lone `test` becomes `{ it }`
		function unDefault(fixer, specifier, itImported) {
			const { range: [start, end] } = specifier
			const { text } = sourceCode
			const brace = text.indexOf('{', end)
			if(
				!specifier.parent.specifiers
					.some(({ type }) => type === 'ImportSpecifier')
			) {
				return [fixer.replaceText(specifier, '{ it }')]
			}

			return itImported
				? [fixer.removeRange([start, brace])]
				: [fixer.replaceTextRange([start, brace + 1], '{ it,')]
		}

		function rename(fixer, specifier) {
			const { parent } = specifier
			const [variable] = sourceCode.getDeclaredVariables(specifier)
			// an `it` of their own, anywhere in the file, would be shadowed or clash
			const ownIt = sourceCode.scopeManager.scopes.some(({ variables }) =>
				variables.some(({ name, defs }) => name === 'it'
				&& !defs.every(({ node }) => node.type.startsWith('Import')
				&& exportedName(node) === 'it'
				&& TEST_MODULES.has(node.parent.source.value)))
			)
			if(ownIt) {
				return null
			}

			const references = variable.references
				.map(({ identifier }) => identifier)
				.filter(identifier => identifier !== specifier.local)
			const itImported = parent.specifiers.some(other => other !== specifier
			&& other.type === 'ImportSpecifier'
			&& other.imported.name === 'it')
			const fixes
				= references.map(identifier => fixer.replaceText(identifier, 'it'))
			if(specifier.type === 'ImportDefaultSpecifier') {
				return [...fixes, ...unDefault(fixer, specifier, itImported)]
			}

			if(!itImported) {
				return [...fixes, fixer.replaceText(specifier, 'it')]
			}

			// `it` is imported already; drop `test` and its comma
			const { specifiers } = parent
			const index = specifiers.indexOf(specifier)
			const next = specifiers[index + 1]
			const previous = specifiers[index - 1]
			const range = next
				? [specifier.range[0], next.range[0]]
				: [previous.range[1], specifier.range[1]]
			return [...fixes, fixer.removeRange(range)]
		}
	}
}

export default {
	meta: { name: 'test-names' },
	rules: { 'fits-line': fitsLine, 'prefer-it': preferIt }
}
