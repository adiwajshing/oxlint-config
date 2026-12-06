import dprint from '@ben_12/eslint-plugin-dprint'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { parseSync as parseText } from 'oxc-parser'
import { createCache } from './cache.mjs'

// dprint always prints `async (x) =>` and `catch {}`, and has no option for
// `async(x) =>` or `catch{}`, which is our house style. Drop only the
// diagnostics that insert those spaces.
// It also cannot print our house layout (docs/line-break-spec.md): it hugs
// non-last arguments, breaks after `=>`, keeps the first call on the head of a
// chain and never breaks before `=`. Its output is rewritten by the layout
// rules below before the plugin diffs it, so the layout stays a function of
// the AST and the line width alone.
// ponytail: the layout rules are text-level rewrites, so ranges with comments
// or multi-line literals are left as dprint printed them. If dprint ever adds
// options for these, delete this wrapper and load
// @ben_12/eslint-plugin-dprint directly.
const typescript = dprint.rules.typescript

// the plugin calls `format` through its module exports on every run
const require = createRequire(import.meta.url)
const dprintModule
	= require('@ben_12/eslint-plugin-dprint/dist/lib/dprint/dprint.js')
const format = dprintModule.format
// the plugin looks `@dprint/typescript` up from its own location, which fails
// silently when a package manager nests it under this package, as npm does for
// a git dependency. Hand it over explicitly, resolved from here.
const typescriptFormatter = require('@dprint/typescript')

// importing this file changes nothing; the first `create` swaps `format` and
// opens the cache
let installed = false
function install() {
	if(installed) {
		return
	}

	installed = true
	// the result depends on this code, on what it runs on, and on the file
	const cache = createCache(
		join(process.cwd(), 'node_modules', '.cache', 'oxlint-config'),
		[
			readFileSync(new URL(import.meta.url), 'utf8'),
			...['@ben_12/eslint-plugin-dprint', '@dprint/typescript', 'oxc-parser']
				.map(name => require(`${name}/package.json`).version)
		].join('\n')
	)

	dprintModule.format = (
		configFile,
		config,
		hostConfigs,
		filePath,
		fileText,
		configName,
		formatterInput
	) => {
		if(configName !== 'typescript') {
			return format(
				configFile,
				config,
				hostConfigs,
				filePath,
				fileText,
				configName,
				formatterInput
			)
		}

		formatterInput ||= typescriptFormatter
		return cache.run(
			JSON.stringify([filePath, config, configFile, hostConfigs]),
			fileText,
			() => {
				const source = unwrapArrowBodies(fileText, filePath)
				const formatted = format(
					configFile,
					config,
					hostConfigs,
					filePath,
					source,
					configName,
					formatterInput
				)
				return layout(formatted, {
					filename: filePath,
					source,
					lineWidth: config.lineWidth,
					indentWidth: config.indentWidth,
					formatSnippet: (snippet, lineWidth) => format(
						configFile,
						{ ...config, lineWidth },
						hostConfigs,
						filePath,
						snippet,
						configName,
						formatterInput
					)
				})
			}
		)
	}
}

export default {
	meta: { name: 'dprint' },
	rules: {
		extended: {
			...typescript,
			create(context) {
				install()
				const { sourceCode } = context
				const wrapped = Object.create(context, {
					report: {
						value(descriptor) {
							if(!isHouseStyleSpace(descriptor.loc)) {
								context.report(descriptor)
							}
						}
					}
				})
				return typescript.create(wrapped)

				function isHouseStyleSpace({ start, end }) {
					// an "add" difference has an empty range
					if(start.line !== end.line || start.column !== end.column) {
						return false
					}

					const index = sourceCode.getIndexFromLoc(start)
					const { text } = sourceCode
					const keyword = text.slice(index - 5, index)
					return (keyword === 'async' && text[index] === '(')
						|| (keyword === 'catch' && text[index] === '{')
				}
			}
		}
	}
}

const MAX_REWRITES = 10_000
// dprint prints anything that can be one line on one line at this width
const FLAT_WIDTH = 10_000
const DECLARATION = 'const _ = '
const TYPE_DECLARATION = 'type _ = '
// comments read by tools, which must not be reworded
const DIRECTIVES = [
	'eslint',
	'oxlint',
	'@ts-',
	'@type ',
	'@satisfies ',
	'#(?:end)?region',
	'istanbul',
	'c8 ',
	'v8 ',
	'prettier-',
	'dprint-',
	'biome-'
]
const DIRECTIVE = new RegExp('^(?:' + DIRECTIVES.join('|') + ')')
const LIST_MARKER = /^(?:[-*+]|\d+[.)]) /

// initialisers that keep `=` on the line and break by their own rule
const HUGGED_INITIALISERS = new Set([
	'ObjectExpression',
	'ArrayExpression',
	'ArrowFunctionExpression',
	'FunctionExpression',
	'ClassExpression',
	'TemplateLiteral',
	'JSXElement',
	'JSXFragment'
])
const TRANSPARENT = new Set([
	'ParenthesizedExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion'
])
const FUNCTIONS = new Set(
	['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']
)

/**
 * @param {string} text dprint's output
 * @param {{
 *   filename: string,
 *   source: string,
 *   lineWidth: number,
 *   indentWidth: number,
 *   formatSnippet: (snippet: string, lineWidth: number) => string
 * }} options source is the text dprint formatted; formatSnippet formats a
 * snippet such as `const _ = <expression>` with dprint
 */
export function layout(text, options) {
	const { filename, source, formatSnippet } = options
	options = {
		...options,
		formatSnippet: (snippet, lineWidth) =>
			restoreTemplates(snippet, formatSnippet(snippet, lineWidth), filename)
	}

	text = restoreTemplates(source, text, filename)
	for(const [find, apply] of [
		[findClassHeritage, hugHeritage],
		[findAssignments, breakBeforeOperator],
		[findCasts, breakBeforeType],
		[findHuggedConditionals, unhugConditional],
		[findObjectUnions, unhugUnion],
		[findSplitChains, joinChain],
		[findChains, splitChain],
		[findHuggableCalls, hugArgument],
		[findParameters, hugParameter],
		[findBrokenParameters, joinParameters],
		[findParameterLists, packParameters],
		[findCalls, expandCall],
		[findArrowBodies, hugArrowBody],
		[findHuggedArrays, unhugArray],
		[findLongImports, breakImport],
		// code that moved a level deeper can push its comments past the width
		[findLongComments, wrapComment]
	]) {
		text = rewrite(text, options, find, apply)
	}

	return text
}

// `() => (value)` is `() => value`. dprint keeps the parentheses, and a second
// fixer taking them out in the same pass overlaps dprint's own edits, so they
// go before dprint formats. A conditional, an arrow, JSX, an object literal and
// a sequence keep theirs.
const KEEP_PARENS = new Set([
	'ConditionalExpression',
	'ArrowFunctionExpression',
	'JSXElement',
	'JSXFragment',
	'ObjectExpression',
	'SequenceExpression'
])

function unwrapArrowBodies(text, filename) {
	const { errors } = parseSync(filename, text)
	return errors.length
		? text
		: rewrite(text, { filename }, findWrappedBodies, unwrapBody)
}

function findWrappedBodies(program, { text, comments }) {
	return [...walk(program)].filter(({ node: { type, body } }) => {
		if(
			type !== 'ArrowFunctionExpression'
			|| body.type !== 'ParenthesizedExpression'
		) {
			return false
		}

		const { expression } = body
		return !KEEP_PARENS.has(expression.type)
			// `({}).x` would read as a block
			&& text[expression.start] !== '{'
			&& !comments.some(({ start, end }) =>
				start >= body.start && end <= expression.start
				|| start >= expression.end && end <= body.end
			)
	})
}

function unwrapBody({ node: { body } }, { text }) {
	const { expression } = body
	return text.slice(0, body.start)
		+ text.slice(expression.start, expression.end)
		+ text.slice(body.end)
}

// each pass parses the text the previous one left, which is the same text
// whenever that pass changed nothing
// ~40% faster than the default JSON transfer of the AST
const RAW = { experimentalRawTransfer: true }
let parsed
function parseSync(filename, text) {
	if(parsed?.filename !== filename || parsed.text !== text) {
		parsed = { filename, text, result: parseText(filename, text, RAW) }
	}

	return parsed.result
}

function rewrite(text, options, find, apply) {
	const failed = new Set()
	for(let i = 0; i < MAX_REWRITES; i++) {
		const { program, comments, errors } = parseSync(options.filename, text)
		assert(!errors.length, `Cannot parse ${options.filename}`)

		const context = { text, comments, options }
		const templates = outermostTemplates(program)
		const candidates = find(program, context)
		// the last candidate first; one the rule leaves as dprint printed it
		// does not change the text, so the next one reuses this parse
		let rewritten
		for(let j = candidates.length - 1; j >= 0 && !rewritten; j--) {
			const candidate = candidates[j]
			const { node } = candidate
			if(isInside(templates, node) || failed.has(keyOf(text, node))) {
				continue
			}

			const result = apply(candidate, context)
			if(result === undefined || result === text) {
				failed.add(keyOf(text, node))
			} else {
				rewritten = result
			}
		}

		if(!rewritten) {
			return text
		}

		text = rewritten
	}

	assert.fail(`Layout did not settle for ${options.filename}`)
}

// templates are kept exactly as written, `${}` contents included
function restoreTemplates(source, text, filename) {
	if(!source.includes('`')) {
		return text
	}

	const original = parseTemplates(source, filename)
	const formatted = parseTemplates(text, filename)
	assert.equal(formatted.length, original.length)
	return formatted.reduceRight((
		restored, template, i
	) => restored.slice(0, template.start)
	+ source.slice(original[i].start, original[i].end)
	+ restored.slice(template.end), text)
}

function parseTemplates(text, filename) {
	const { program, errors } = parseSync(filename, text)
	assert(!errors.length, `Cannot parse ${filename}`)
	return outermostTemplates(program)
}

function outermostTemplates(program) {
	const templates = [...walk(program)]
		.map(({ node }) => node)
		.filter(node => node.type === 'TemplateLiteral')
		.sort((a, b) => a.start - b.start)
	let end = -1
	return templates.filter(template => {
		const outermost = template.start >= end
		end = Math.max(end, template.end)
		return outermost
	})
}

function isInside(templates, node) {
	return templates
		.some(({ start, end }) => start < node.start && node.end <= end)
}

function keyOf(text, node) {
	return `${leadingTabs(text, node.start)}:${text.slice(node.start, node.end)}`
}

// `const x\n\t= await call(…)` when the initialiser fits flat on the next line

function findAssignments(program, { text }) {
	return [...walk(program)].filter(({ node, parent }) => {
		const parts = assignmentParts(node, parent)
		if(!parts) {
			return false
		}

		const { lhsEnd, init } = parts
		const gap = text.slice(lhsEnd, init.start)
		// dprint either left `= init` on the line or ended the line with `=`
		const broken = /=[ \t]*\n\s*$/.test(gap)
		return (broken || !HUGGED_INITIALISERS.has(unwrap(init).type))
			&& !text.slice(node.start, lhsEnd).includes('\n')
			&& (broken
				|| (!gap.includes('\n')
					&& text.slice(init.start, init.end).includes('\n')))
	})
}

// `class X extends Base<` … `> {`: the keyword stays on the class line and the
// type arguments break, instead of `extends` on a line of its own one level
// deeper

function findClassHeritage(program, { text, options }) {
	return [...walk(program)].filter(({ node }) => {
		const heritage = heritageOf(node)
		if(!heritage) {
			return false
		}

		// dprint keeps `extends X<…> {` flat on a line of its own when that
		// fits; only when it does not is the clause hugged
		const { keyword, base, typeArguments } = heritage
		const flat = `${'\t'.repeat(leadingTabs(text, node.start) + 1)}${keyword} `
			+ `${text.slice(base.start, typeArguments.end)} {`
		return text.slice(node.id.end, typeArguments.start).includes('\n')
			&& (flat.includes('\n')
				|| columns(flat, options.indentWidth) > options.lineWidth)
	})
}

function hugHeritage({ node }, context) {
	const { text, comments, options } = context
	const { keyword, base, typeArguments } = heritageOf(node)
	const { id, typeParameters, body } = node
	const start = (typeParameters || id).end
	const level = leadingTabs(text, node.start)
	const indent = '\t'.repeat(level + 1)
	// dprint put the arguments two levels in; they move one level out
	const params = typeArguments.params
		.map(({ start, end }) => dedent(`${indent}${text.slice(start, end)}`))
	const head = `${text.slice(lineStart(text, id.start), start)} ${keyword} `
		+ `${text.slice(base.start, typeArguments.start)}<`
	const lines = [
		head,
		...params.flatMap((param, i) => param
			.split('\n')
			.map((line, j, all) =>
				i < params.length - 1 && j === all.length - 1 ? `${line},` : line
			))
	]
	if(
		hasComment(comments, start, body.start)
		|| typeArguments.params.some(hasFlatLines)
		|| lines
			.some(line => columns(line, options.indentWidth) > options.lineWidth)
	) {
		return
	}

	return `${text.slice(0, start)} ${keyword} `
		+ `${text.slice(base.start, typeArguments.start)}<\n`
		+ `${params.join(',\n')}\n${'\t'.repeat(level)}> ${text.slice(body.start)}`
}

// the one `extends` or `implements` clause of a class that has type arguments
function heritageOf(node) {
	if(node.type !== 'ClassDeclaration' || !node.id) {
		return
	}

	const { superClass, superTypeArguments, implements: implemented } = node
	if(superClass && !implemented.length) {
		return superTypeArguments
			&& {
				keyword: 'extends',
				base: superClass,
				typeArguments: superTypeArguments
			}
	}

	const [only] = implemented
	return !superClass
		&& implemented.length === 1
		&& only.typeArguments
		&& {
			keyword: 'implements',
			base: only.expression,
			typeArguments: only.typeArguments
		}
}

function breakBeforeOperator({ node, parent }, context) {
	const { text, comments, options } = context
	const { lhsEnd, init } = assignmentParts(node, parent)
	const gap = text.slice(lhsEnd, init.start)
	const operator = /^\s*(\S*=)\s*$/.exec(gap)?.[1]
	if(!operator || hasComment(comments, node.start, init.end)) {
		return
	}

	const indent = '\t'.repeat(leadingTabs(text, node.start) + 1)
	const flat = hasFlatLines(init)
		? undefined
		: formatExpression(text.slice(init.start, init.end), FLAT_WIDTH, context)
	const line = `${indent}${operator} ${flat}`
	if(
		flat
		&& !flat.includes('\n')
		&& columns(line, options.indentWidth) <= options.lineWidth
	) {
		return `${text.slice(0, lhsEnd)}\n${line}${text.slice(init.end)}`
	}

	if(gap.includes('\n')) {
		// the initialiser stays as dprint broke it, with the operator moved
		return `${text.slice(0, lhsEnd)}\n${indent}${operator} ${text.slice(init.start)}`
	}
}

function assignmentParts(node, parent) {
	if(node.type === 'VariableDeclaration') {
		const [declarator] = node.declarations
		const inForHeader = parent?.type.startsWith('For')
		return node.declarations.length === 1 && declarator.init && !inForHeader
			? { lhsEnd: declarator.id.end, init: declarator.init }
			: undefined
	}

	if(
		node.type === 'ExpressionStatement'
		&& node.expression.type === 'AssignmentExpression'
	) {
		const { left, right } = node.expression
		return { lhsEnd: left.end, init: right }
	}
}

function unwrap(node) {
	return TRANSPARENT.has(node.type) ? unwrap(node.expression) : node
}

// `value as {` … `} | null`: a cast to an object type goes on a line of its
// own when it fits there flat, instead of dprint's hug. The `as` stays at the
// end of the line: TypeScript does not parse one that starts a line.

function findCasts(program, { text }) {
	return [...walk(program)].filter(({ node: { type, typeAnnotation } }) =>
		type === 'TSAsExpression'
		&& text[typeAnnotation.start] === '{'
		&& isMultiLine(text, typeAnnotation)
	)
}

function breakBeforeType({ node }, context) {
	const { text, options } = context
	const { typeAnnotation } = node
	// `_ as {…}` formatted flat; a comment or string that dprint cannot flatten
	// leaves it multi-line, and the cast keeps dprint's layout
	const type = text.slice(typeAnnotation.start, typeAnnotation.end)
	const flat = formatExpression(`_ as ${type}`, FLAT_WIDTH, context)
	const line = flat
		&& `${'\t'.repeat(leadingTabs(text, node.start) + 1)}${flat.slice(5)}`
	if(
		!flat
		|| flat.includes('\n')
		|| columns(line, options.indentWidth) > options.lineWidth
	) {
		return
	}

	return `${text.slice(0, typeAnnotation.start).trimEnd()}\n${line}`
		+ text.slice(typeAnnotation.end)
}

// A union with an object member, spread over several lines: one member on each
// line after the first, each starting with `|`. The first stays on the `=` (or
// `key:`) line when it fits there flat, otherwise it starts the next line like
// the rest. dprint hugs the object members instead (`{ … } | {` … `} | { … }`).

function findObjectUnions(program, { text }) {
	return [...walk(program)].filter(({ node }) => node.type === 'TSUnionType'
	&& isMultiLine(text, node)
	&& node.types.some(member => member.type === 'TSTypeLiteral')
	&& unionHead(node, text))
}

function unhugUnion({ node }, context) {
	const { text, comments, options: { indentWidth, lineWidth } } = context
	const { types, end } = node
	const { headEnd, head } = unionHead(node, text)
	if(hasComment(comments, headEnd, end, types)) {
		return
	}

	const indent = '\t'.repeat(leadingTabs(text, headEnd) + 1)
	const room = lineWidth - columns(indent, indentWidth) - 2
	const [first, ...rest] = types
	const flat
		= formatType(text.slice(first.start, first.end), FLAT_WIDTH, context)
	const onHead = !!flat
		&& !flat.includes('\n')
		&& columns(head + flat, indentWidth) <= lineWidth
	// already laid out like this, whatever is inside the members
	const lead = onHead ? ' ' : `\n${indent}| `
	if(
		text.slice(headEnd, first.start) === lead
		&& rest.every(
			(member, i) => text.slice(types[i].end, member.start) === `\n${indent}| `
		)
	) {
		return
	}

	const members = [first, ...rest].map((member, i) => {
		const source = text.slice(member.start, member.end)
		const formatted = i || !onHead ? formatType(source, room, context) : flat
		return formatted && indentLines(formatted, indent)
	})
	if(!members.every(Boolean)) {
		return
	}

	const [firstMember, ...others] = members
	const lines = others.map(member => `\n${indent}| ${member}`)
	const body = onHead
		? ` ${firstMember}${lines.join('')}`
		: `\n${indent}| ${firstMember}${lines.join('')}`
	return text.slice(0, headEnd) + body + text.slice(end)
}

// where the union begins: after the `=` of a type alias or the `:` of a
// property, parameter or variable. Not a return type, which has no line of its
// own to continue from.
function unionHead({ types }, text) {
	const headEnd = text.slice(0, types[0].start).search(/\s*\|?\s*$/)
	const head = `${text.slice(lineStart(text, headEnd), headEnd)} `
	return /[^)][=:] $/.test(head) && { headEnd, head }
}

// `A extends B\n\t? C\n\t: D` instead of dprint's `A extends B ? C\n\t: D`: it
// hugs the first `?` whatever the options, though `?` and `:` each start a line

function findHuggedConditionals(program, { text }) {
	return [...walk(program)].filter(({ node }) => {
		const { type, extendsType, trueType, falseType } = node
		return type === 'TSConditionalType'
			&& / \? /.test(text.slice(extendsType.end, trueType.start))
			&& /^\n\t*: $/.test(text.slice(trueType.end, falseType.start))
	})
}

function unhugConditional({ node }, { text }) {
	const { extendsType, trueType, falseType } = node
	// `?` joins the `:` below it; dprint only hugs a true type that is one line
	const [, indent] = /^\n(\t*)/.exec(text.slice(trueType.end, falseType.start))
	return `${text.slice(0, extendsType.end)}\n${indent}? `
		+ text.slice(trueType.start)
}

// the head alone on the first line, then one `.link(…)` per line

function findChains(program, { text, options }) {
	return [...walk(program)].filter(({ node, parent }) => {
		const chain = chainOf(node, parent, text)
		const source = text.slice(node.start, node.end)
		return chain
			&& (source.includes('\n') || (source.includes('`') && wide(node)))
			&& chain.links.some(({ start }) => !startsLine(text, start))
	})

	// restoring a template onto one line can leave a chain dprint thought it
	// had fitted on a line that is too wide
	function wide({ start, end }) {
		const line = text.slice(lineStart(text, start), end)
			+ /^[^\n]*/.exec(text.slice(end))[0]
		return columns(line, options.indentWidth) > options.lineWidth
	}
}

// `Array.from({ length }).map(async() => {` … `})`: the chain stays as dprint
// hugged it when only the last link's hugged function runs over and the
// line it opens on fits
function hugsLastLink(top, text, options) {
	const hugged = huggedLast(top, text)
	if(!hugged) {
		return false
	}

	const open = top.start + text.slice(top.start, top.end).indexOf('\n')
	const line = text.slice(lineStart(text, top.start), open)
	return open >= hugged.start
		&& columns(line, options.indentWidth) <= options.lineWidth
		&& !text.slice(hugged.end, top.end).includes('\n')
}

// the hugged function argument of the chain's last call
function huggedLast(top, text) {
	// a property read after the last call belongs to its link
	let call = top
	while(call.type === 'MemberExpression') {
		call = call.object
	}

	const hugged = call.arguments.length && huggedOf(call, text)
	return FUNCTIONS.has(hugged?.type) && hugged
}

// a chain split one link per line goes back on one line when its last link
// runs over in a hugged argument; splitChain splits it again unless the
// hugged form fits
function findSplitChains(program, { text }) {
	return [...walk(program)].filter(({ node, parent }) => {
		const chain = chainOf(node, parent, text)
		return chain
			&& huggedLast(node, text)
			&& !hasFlatLines(node)
			&& chain.links.some(({ start }) => startsLine(text, start))
	})
}

function joinChain({ node: top, parent }, { text, options }) {
	const chain = chainOf(top, parent, text)
	const { headEnd, links } = chain
	const last = links.at(-1)
	const open = text.indexOf('\n', huggedLast(top, text).start)
	const opening = text.slice(0, headEnd)
		+ links
			.slice(0, -1)
			.map(({ start, end }) => text.slice(start, end))
			.join('')
		+ text.slice(last.start, open)
	// only when the line it opens on still fits
	if(
		columns(
			opening.slice(lineStart(opening, opening.length)),
			options.indentWidth
		) > options.lineWidth
	) {
		return
	}

	// the hugged argument moves out one level with its link
	return opening
		+ text.slice(open, top.end).replaceAll('\n\t', '\n')
		+ text.slice(top.end)
}

function splitChain({ node: top, parent }, context) {
	const { text, options } = context
	const { headEnd, links } = chainOf(top, parent, text)
	// a comment between links already stops chainOf, one inside a link is
	// formatted with it
	if(hasFlatLines(top)) {
		return
	}

	const level = leadingTabs(text, top.start) + 1
	const room = options.lineWidth - level * options.indentWidth
	// a single link only folds when it fits on its own line, flat, and its
	// head is one line
	const single = links.length === 1
	const formatted = links.map(link => formatExpression(
		text.slice(link.start, link.end),
		single ? FLAT_WIDTH : room,
		context,
		'_'
	))
	const indent = '\t'.repeat(level)
	// whatever follows the call on its line (` as T`, a comma) rides along
	const tail = /^[^\n]*/.exec(text.slice(top.end))[0]
	if(
		formatted.includes(undefined)
		|| (single
			&& (formatted[0].includes('\n')
				|| text.slice(top.start, headEnd).includes('\n')
				|| columns(indent + formatted[0] + tail, options.indentWidth)
					> options.lineWidth))
	) {
		return
	}

	// a chain stays as dprint hugged it when only the last link's hugged
	// function runs over: a last link that fits flat goes on its own line
	const flat = !formatted.at(-1).includes('\n')
		&& columns(indent + formatted.at(-1) + tail, options.indentWidth)
			<= options.lineWidth
	if(links.length > 1 && !flat && hugsLastLink(top, text, options)) {
		return
	}

	// a namespace (`Array`, `Object`) takes the first link when every link fits
	// on a line: `Array.from(x)` then one link per line
	const head = text.slice(top.start, headEnd)
	const [firstLink, ...rest] = formatted
	if(
		links.length > 1
		&& /^[A-Z][\w$]*$/.test(head)
		&& flat
		&& formatted.every(link => !link.includes('\n'))
		&& columns(
			text.slice(lineStart(text, top.start), headEnd) + firstLink,
			options.indentWidth
		) <= options.lineWidth
	) {
		return text.slice(0, headEnd)
			+ firstLink
			+ rest.map(link => `\n${indent}${link}`).join('')
			+ text.slice(top.end)
	}

	const body
		= formatted.map(link => `\n${indent}${indentLines(link, indent)}`).join('')
	return text.slice(0, headEnd) + body + text.slice(top.end)
}

// a chain has one or more `.method(…)` links; a property read after a call
// belongs to that call's link, and everything before the first link is the
// head. Two or more links always split; a single link only folds away from its
// head instead of dprint breaking its arguments or arrow body
function chainOf(top, parent, text) {
	const continued
		= (parent?.type === 'MemberExpression' && parent.object === top)
		|| (parent?.type === 'CallExpression' && parent.callee === top)
	if(continued || !['CallExpression', 'MemberExpression'].includes(top.type)) {
		return
	}

	const links = []
	let node = top
	let end = top.end
	while(node.type === 'CallExpression' || node.type === 'MemberExpression') {
		if(node.type === 'MemberExpression') {
			node = node.object
			continue
		}

		const dot = linkStart(node.callee, text)
		if(dot === undefined) {
			break
		}

		links.unshift({ start: dot, end })
		node = node.callee.object
		end = node.end
	}

	// the head ends where its last link was cut, before any whitespace
	return links.length ? { headEnd: end, links } : undefined
}

function linkStart(callee, text) {
	if(callee.type !== 'MemberExpression' || callee.computed) {
		return
	}

	const gap = text.slice(callee.object.end, callee.property.start)
	const match = /^(\s*)\??\.\s*$/.exec(gap)
	return match ? callee.object.end + match[1].length : undefined
}

// `function f({\n\ta\n}: Opts)` instead of `function f(\n\t{ a }: Opts\n)`

function findParameters(program, { text }) {
	return [...walk(program)]
		.filter(({ node }) => FUNCTIONS.has(node.type))
		.filter(({ node }) => node.params.length === 1)
		.filter(({ node: { params: [param] } }) => {
			const open = text.lastIndexOf('(', param.start)
			return !!destructured(param)
				&& /^\(\n\t*$/.test(text.slice(open, param.start))
				&& /^\n\t*\)/.test(text.slice(param.end))
		})
}

function hugParameter({ node: fn }, { text, comments, options }) {
	const [param] = fn.params
	const pattern = destructured(param)
	const object = pattern.type === 'ObjectPattern'
	const elements = object ? pattern.properties : pattern.elements
	const open = text.lastIndexOf('(', param.start)
	if(
		!elements.length
		|| elements.includes(null)
		|| hasComment(comments, open, param.end)
		|| hasFlatLines(param)
	) {
		return
	}

	const { typeAnnotation } = pattern
	const close = text.lastIndexOf(
		object ? '}' : ']',
		typeAnnotation ? typeAnnotation.start : pattern.end
	)
	const level = leadingTabs(text, open)
	const indent = '\t'.repeat(level + 1)
	const entries
		= elements.map(element => dedent(text.slice(element.start, element.end)))
	// one line of entries when they fit there, otherwise one per line
	const packed = indent + entries.join(', ')
	const body
		= !packed.includes('\n')
			&& columns(packed, options.indentWidth) <= options.lineWidth
			? packed
			: entries.map(entry => indent + entry).join(',\n')
	return text.slice(0, open + 1)
		+ text[pattern.start]
		+ `\n${body}\n${'\t'.repeat(level)}`
		+ text[close]
		// dprint moves the type and the default to the next line when
		// `{ … }: Type = {}` did not fit
		+ dedent(
			text
				.slice(close + 1, param.end)
				.replace(/^:\n\t*/, ': ')
				.replace(/ =\n\t*/, ' = ')
		)
		+ text.slice(param.end).replace(/^\n\t*\)/, ')')
}

function destructured(param) {
	const pattern = param.type === 'AssignmentPattern' ? param.left : param
	return pattern.type === 'ObjectPattern' || pattern.type === 'ArrayPattern'
		? pattern
		: undefined
}

// parameters on the line the function opens on when the whole line fits,
// instead of dprint's one per line: `map((\n\tskill\n): T => [` is
// `map((skill): T => [`

function findBrokenParameters(program, { text }) {
	return [...walk(program)]
		.filter(({ node }) => FUNCTIONS.has(node.type) && node.params.length)
		.filter(
			({ node: { params } }) => /^\n\t*\)/.test(text.slice(params.at(-1).end))
		)
}

function joinParameters({ node: fn }, { text, options }) {
	const { params, body } = fn
	const open = text.lastIndexOf('(', params[0].start)
	const [gap] = /^\n\t*/.exec(text.slice(params.at(-1).end))
	const close = params.at(-1).end + gap.length
	// a return type that runs over lines stays as dprint printed it
	if(isMultiLine(text, { start: close, end: body.start })) {
		return
	}

	const list
		= params.map(param => text.slice(param.start, param.end)).join(', ')
	const line = text.slice(lineStart(text, open), open + 1)
		+ list
		+ /^[^\n]*/.exec(text.slice(close))[0]
	if(columns(line, options.indentWidth) > options.lineWidth) {
		return
	}

	return text.slice(0, open + 1) + list + text.slice(close)
}

// parameters on one line between the parentheses when they fit there,
// instead of dprint's one per line

function findParameterLists(program, { text }) {
	return [...walk(program)]
		.filter(({ node }) => FUNCTIONS.has(node.type))
		.filter(({ node: { params } }) => params.length > 1)
		.filter(({ node: { params } }) => {
			const open = text.lastIndexOf('(', params[0].start)
			return /^\(\n\t*$/.test(text.slice(open, params[0].start))
				&& /^\n\t*\)/.test(text.slice(params.at(-1).end))
				&& params
					.slice(1)
					.some(
						(param, i) => text.slice(params[i].end, param.start).includes('\n')
					)
		})
}

function packParameters({ node: { params } }, { text, options }) {
	const lines = params.map(param => text.slice(param.start, param.end))
	const separated = params
		.slice(1)
		.every((param, i) => /^,\s*$/.test(text.slice(params[i].end, param.start)))
	if(!separated || lines.some(line => line.includes('\n'))) {
		return
	}

	const line = lines.join(', ')
	const indent = '\t'.repeat(leadingTabs(text, params[0].start))
	if(columns(indent + line, options.indentWidth) > options.lineWidth) {
		return
	}

	return text.slice(0, params[0].start) + line + text.slice(params.at(-1).end)
}

// a first argument that is a function with a multi-line body, or a multi-line
// object or array, hugs the call (`route(async({` … `}, {` … `})`) instead of
// its body sitting one level deeper; a function's parameters break to make the
// first line fit. A function with a block body that is the only multi-line
// argument does the same after the single-line ones
// (`mock(t, async function*({` … `}, { times: 1 })`), when dprint did not hug
// it

function findHuggableCalls(program, { text }) {
	return [...walk(program)].filter(({ node }) => {
		const [first] = node.arguments || []
		return isCall(node)
			&& first
			&& huggedOf(node, text)
			&& text.slice(openParen(node, text), first.start).includes('\n')
	})
}

function huggedOf(call, text) {
	const { arguments: args } = call
	const [first] = args
	if(
		first.type !== 'SpreadElement'
		&& isMultiLine(text, FUNCTIONS.has(first.type) ? first.body : first)
		&& (FUNCTIONS.has(first.type) || isCollection(first))
	) {
		return first
	}

	// otherwise the one multi-line argument, when it is a function
	const [only, ...more] = args.filter(arg => isMultiLine(text, arg))
	return args.length > 1
		&& !more.length
		&& FUNCTIONS.has(only?.type)
		&& only.body.type === 'BlockStatement'
		&& isMultiLine(text, only.body)
		&& only
}

function hugArgument({ node: call }, context) {
	const { text, comments, options } = context
	const { arguments: args } = call
	const fn = huggedOf(call, text)
	const before = args.slice(0, args.indexOf(fn))
	const after = args.slice(args.indexOf(fn) + 1)
	const open = openParen(call, text)
	const level = leadingTabs(text, open)
	const last = after.at(-1)
	if(
		hasComment(comments, open, call.end, args)
		|| args.some(arg => hasFlatLines(arg))
		|| (last
			&& isMultiLine(text, last)
			&& !isCollection(last)
			&& !FUNCTIONS.has(last.type))
	) {
		return
	}

	const prefix = text.slice(lineStart(text, open), open + 1)
	const { indentWidth, lineWidth } = options
	let source = text.slice(fn.start, fn.end)
	let joined = join()
	if(columns(prefix + joined[0], indentWidth) > lineWidth) {
		source = FUNCTIONS.has(fn.type) && splitParameters(fn, text, level)
		if(!source) {
			return
		}

		joined = join()
		// the split only helps when the first line fits now
		if(columns(prefix + joined[0], indentWidth) > lineWidth) {
			return
		}
	}

	// the line where the function closes and the rest follows, plus `)` and
	// whatever followed the call when that is the last line
	const closing = source.split('\n').length - 1
	const tail = /^[^\n]*/.exec(text.slice(call.end))[0]
	const line
		= joined[closing] + (closing === joined.length - 1 ? `)${tail}` : '')
	if(columns(line, indentWidth) > lineWidth) {
		return
	}

	return text.slice(0, open + 1)
		+ joined.join('\n')
		+ ')'
		+ text.slice(call.end)

	function join() {
		return [
			...before.map(arg => text.slice(arg.start, arg.end)),
			source,
			...after.map(arg => text.slice(arg.start, arg.end))
		]
			.map(dedent)
			.join(', ')
			.split('\n')
	}
}

// `async(\n\tparams\n) => {`, one parameter per line; packing and hugging
// follow in their own rules
function splitParameters(fn, text, level) {
	const { params } = fn
	const [first] = params
	if(!first) {
		return
	}

	const open = text.lastIndexOf('(', first.start)
	const close = text.indexOf(')', params.at(-1).end)
	if(
		!/^\(\s*$/.test(text.slice(open, first.start))
		|| !/^\s*$/.test(text.slice(params.at(-1).end, close))
		|| params.some(param => isMultiLine(text, param))
	) {
		return
	}

	const indent = '\t'.repeat(level + 2)
	const lines = params
		.map(param => indent + text.slice(param.start, param.end))
		.join(',\n')
	const source = text.slice(fn.start, fn.end)
	return `${source.slice(0, open + 1 - fn.start)}\n${lines}\n`
		+ `${'\t'.repeat(level + 1)}${source.slice(close - fn.start)}`
}

// one argument per line, unless the last one hugs because not all fit flat;
// a single object or array moves the same way

function findCalls(program, { text, options }) {
	return [...walk(program)].filter(({ node, parent }) => {
		const { arguments: args } = node
		// a chain that stays hugged keeps its last link as dprint printed it
		const chain = chainOf(node, parent, text)
		if(chain?.links.length > 1 && hugsLastLink(node, text, options)) {
			return false
		}

		// a single argument only moves when it is an object or array literal, or
		// an arrow with an expression body (dprint breaks after its `=>`)
		if(
			!isCall(node)
			|| !args.length
			|| (args.length === 1
				&& !isCollection(args[0])
				&& !isExpressionArrow(args[0]))
		) {
			return false
		}

		const open = openParen(node, text)
		// arguments already on their own lines, or the call is one line
		return !text.slice(open, node.arguments[0].start).includes('\n')
			&& text.slice(open, node.end).includes('\n')
	})
}

function expandCall({ node: call }, context) {
	const { text, comments } = context
	const open = openParen(call, text)
	assert(text[call.end - 1] === ')')
	if(hasComment(comments, open, call.end, call.arguments)) {
		return
	}

	const baseLevel = leadingTabs(text, open)
	const level = baseLevel + 1
	const lastIndex = call.arguments.length - 1
	const args = call.arguments
		.map((arg, i) => formatArgument(arg, i < lastIndex, level, context))
	if(args.includes(undefined)) {
		return
	}

	// a non-last object or array never hugs, except the first (see
	// hugArgument); a hugged last argument or a non-last function stays as
	// dprint printed it unless every argument fits
	const [first] = call.arguments
	const movesCollection = call.arguments
		.slice(0, -1)
		.some(arg => arg !== first && isCollection(arg) && isMultiLine(text, arg))
	if(!movesCollection && args.some(arg => arg.includes('\n'))) {
		return
	}

	const indent = '\t'.repeat(level)
	const body = args.map(arg => indent + arg).join(',\n')
	return `${text.slice(0, open + 1)}\n${body}\n${'\t'.repeat(baseLevel)})`
		+ text.slice(call.end)
}

function formatArgument(arg, hasComma, level, context) {
	const { text, options } = context
	const source = text.slice(arg.start, arg.end)
	if(!source.includes('\n')) {
		return source
	}

	if(hasFlatLines(arg)) {
		return
	}

	const spread = arg.type === 'SpreadElement'
	const prefix = spread ? '...' : ''
	const expression = spread ? arg.argument : arg
	// the argument is laid out as if it started its own line at this level
	const room = options.lineWidth
		- level * options.indentWidth
		- prefix.length
		- (hasComma ? 1 : 0)
	const formatted = formatExpression(
		text.slice(expression.start, expression.end),
		room,
		context
	)
	return formatted && prefix + indentLines(formatted, '\t'.repeat(level))
}

// `[\n\t{ … }\n]` instead of dprint's `[{\n…\n}]` for a sole entry

function findHuggedArrays(program, { text }) {
	return [...walk(program)].filter(({ node }) => node.type === 'ArrayExpression'
	&& node.elements.length === 1
	&& !!node.elements[0]
	&& isMultiLine(text, node)
	&& !text.slice(node.start, node.elements[0].start).includes('\n'))
}

function unhugArray({ node: array }, context) {
	const { text, comments } = context
	const [element] = array.elements
	const level = leadingTabs(text, array.start) + 1
	const formatted = formatArgument(element, false, level, context)
	if(
		formatted === undefined
		|| hasComment(comments, array.start, array.end, [element])
		|| !/^\s*\]$/.test(text.slice(element.end, array.end))
	) {
		return
	}

	return `${text.slice(0, array.start + 1)}\n${'\t'.repeat(level)}${formatted}`
		+ `\n${'\t'.repeat(level - 1)}]${text.slice(array.end)}`
}

// an arrow body goes beside the arrow when its first line fits

function findArrowBodies(program, { text }) {
	return [...walk(program)].filter(({ node }) => {
		if(node.type !== 'ArrowFunctionExpression' || !node.expression) {
			return false
		}

		const gap = text.slice(arrowEnd(node, text), node.body.start)
		return gap.includes('\n') && !gap.trim()
	})
}

function hugArrowBody({ node: arrow, parent }, context) {
	const { text, options } = context
	const { body } = arrow
	const end = arrowEnd(arrow, text)
	if(hasFlatLines(body)) {
		return
	}

	const firstLineEnd = text.indexOf('\n', body.start)
	const bodyLine
		= text.slice(body.start, firstLineEnd === -1 ? text.length : firstLineEnd)
	let head = text.slice(0, end)
	const firstLine = `${text.slice(lineStart(text, end), end)} ${bodyLine}`
	if(columns(firstLine, options.indentWidth) > options.lineWidth) {
		head = breakParameters(arrow, end, bodyLine, context)
		if(!head) {
			return
		}
	}

	let tail = text.slice(body.end)
	if(isHuggedLastArgument(arrow, parent, text)) {
		// the call's `)` follows the body instead of sitting on its own line
		tail = tail.replace(/^\n\t*\)/, ')')
	}

	return `${head} ${dedent(text.slice(body.start, body.end))}${tail}`
}

// `(\n\tparams\n) => body` rather than pushing a multi-line body down a level.
// A sole destructured parameter hugs instead (section 9), so it is not broken.
function breakParameters(arrow, end, bodyLine, { text, options }) {
	const { params, body } = arrow
	const [first] = params
	const last = params.at(-1)
	if(
		!first
		|| !isMultiLine(text, body)
		|| (params.length === 1 && destructured(first))
		|| !/^\s*\)/.test(text.slice(last.end))
	) {
		return
	}

	const { indentWidth, lineWidth } = options
	const open = text.lastIndexOf('(', first.start)
	const close = text.indexOf(')', last.end)
	const indent = '\t'.repeat(leadingTabs(text, open))
	const closer = `${indent}${text.slice(close, end)}`
	if(columns(`${closer} ${bodyLine}`, indentWidth) > lineWidth) {
		return
	}

	// the parameters fit on one line: the arrow's own line held them and more
	const inner = text.slice(first.start, last.end)
	return `${text.slice(0, open + 1)}\n${indent}\t${inner}\n${closer}`
}

function isHuggedLastArgument(arrow, parent, text) {
	return !!parent
		&& isCall(parent)
		&& parent.arguments.at(-1) === arrow
		&& !text.slice(openParen(parent, text), arrow.start).includes('\n')
}

function arrowEnd(arrow, text) {
	return text.lastIndexOf('=>', arrow.body.start) + 2
}

// dprint never breaks a lone specifier: `import {\n\tname\n} from 'path'`

function findLongImports(program, { text, options }) {
	return program.body
		.filter(({ type, specifiers, source }) =>
			(type === 'ImportDeclaration' || type === 'ExportNamedDeclaration')
			&& source
			&& specifiers.length === 1
		)
		.filter(node => {
			const line = text.slice(lineStart(text, node.start), node.end)
			return !line.includes('\n')
				&& columns(line, options.indentWidth) > options.lineWidth
		})
		.map(node => ({ node }))
}

function breakImport({ node }, { text, comments }) {
	const [specifier] = node.specifiers
	const open = text.lastIndexOf('{', specifier.start)
	const close = text.indexOf('}', specifier.end)
	if(open < node.start || hasComment(comments, node.start, node.end)) {
		return
	}

	return `${text.slice(0, open)}{\n\t${
		text.slice(specifier.start, specifier.end)
	}\n${text.slice(close)}`
}

// comments wrap at the line width, with the overflow carried into the next
// line of the same paragraph: `// a long\n// comment` instead of one long line

function findLongComments(program, { text, comments, options }) {
	return comments
		.filter(comment => {
			const end = text.indexOf('\n', comment.end)
			return text
				.slice(lineStart(text, comment.start), end === -1 ? undefined : end)
				.split('\n')
				.some(line => columns(line, options.indentWidth) > options.lineWidth)
		})
		.map(node => ({ node }))
}

function wrapComment({ node: comment }, context) {
	const { text, comments, options } = context
	const start = lineStart(text, comment.start)
	const before = text.slice(start, comment.start)
	if(before.trim()) {
		return comment.type === 'Line'
			? moveTrailingComment(comment, start, before, context)
			: undefined
	}

	const region = comment.type === 'Line'
		? lineRun(comment, before, text, comments)
		: blockLines(comment, before, text)
	if(!region) {
		return
	}

	const { lines, from, to } = region
	reflow(lines, options)
	const wrapped = lines.map(line => line.prefix + line.content).join('\n')
	// a one-line block that does not split would only gain lines
	const gained = lines.length === 3
		&& columns(wrapped.split('\n')[1], options.indentWidth) > options.lineWidth
	if(wrapped === text.slice(from, to) || (region.expanded && gained)) {
		return
	}

	return text.slice(0, from) + wrapped + text.slice(to)
}

// `code // comment` that does not fit becomes the comment above the code
function moveTrailingComment(comment, start, before, { text, options }) {
	const code = before.trimEnd()
	const indent = /^[ \t]*/.exec(before)[0]
	const line = proseLine(comment, indent)
	if(
		line.kind === 'skip'
		|| columns(code, options.indentWidth) > options.lineWidth
	) {
		return
	}

	const lines = [line]
	reflow(lines, options)
	const moved = lines.map(line => `${line.prefix}${line.content}\n`).join('')
	return text.slice(0, start) + moved + code + text.slice(comment.end)
}

function proseLine(comment, indent) {
	const space = comment.value.startsWith(' ') ? ' ' : ''
	const content = comment.value.slice(space.length)
	return {
		prefix: `${indent}//${space}`,
		content,
		// `///` and `//!` are tool markers, not prose
		kind: space ? kindOf(content) : 'skip'
	}
}

// consecutive `//` lines; dprint indents them all to the same level
function lineRun(comment, indent, text, comments) {
	const standalone = new Map(
		comments
			.filter(({ type, start }) => type === 'Line' && startsLine(text, start))
			.map(line => [lineStart(text, line.start), line])
	)
	let from = lineStart(text, comment.start)
	while(from && standalone.has(lineStart(text, from - 1))) {
		from = lineStart(text, from - 1)
	}

	const lines = []
	let to = from
	for(let line = standalone.get(from); line; line = standalone.get(to + 1)) {
		lines.push(proseLine(line, indent))
		to = line.end
	}

	markFences(lines)
	return { lines, from, to }
}

// the lines of a block comment; only `*`-guttered lines are prose
function blockLines(comment, indent, text) {
	const from = lineStart(text, comment.start)
	const rows = text.slice(from, comment.end).split('\n')
	const raw = row => ({ prefix: row, content: '', kind: 'skip' })
	if(rows.length === 1) {
		const end = text.indexOf('\n', comment.end)
		const content = comment.value.replace(/^\*?\s*/, '').trimEnd()
		if(text.slice(comment.end, end === -1 ? undefined : end).trim()) {
			return
		}

		const opener = comment.value.startsWith('*') ? '/**' : '/*'
		return {
			from,
			to: comment.end,
			expanded: true,
			lines: [raw(indent + opener), {
				prefix: `${indent} * `,
				content,
				kind: kindOf(content)
			}, raw(`${indent} */`)]
		}
	}

	const lines = rows.map((row, i) => {
		const gutter = /^([ \t]*\* ?)(.*)$/.exec(row)
		if(!i || /^\s*\*\//.test(row) || !gutter) {
			return raw(row)
		}

		return { prefix: gutter[1], content: gutter[2], kind: kindOf(gutter[2]) }
	})
	markFences(lines)
	return { lines, from, to: comment.end }
}

// comment text that must keep its own line: blank, indented (code, tables),
// fences, directives
function kindOf(content) {
	if(
		!content.trim()
		|| /^\s/.test(content)
		|| /^(?:```|\|)/.test(content)
		|| DIRECTIVE.test(content)
		|| content.endsWith('*/')
	) {
		return 'skip'
	}

	return LIST_MARKER.test(content)
		? 'list'
		: content.startsWith('@')
			? 'tag'
			: 'text'
}

function markFences(lines) {
	let fenced = false
	for(const line of lines) {
		if(line.content.startsWith('```')) {
			fenced = !fenced
		} else if(fenced) {
			line.kind = 'skip'
		}
	}
}

// only a `text` line takes the overflow of the line above; a list item or a
// tag wraps under its own marker or on its own line
function reflow(lines, options) {
	const { indentWidth, lineWidth } = options
	for(let i = 0; i < lines.length; i++) {
		const line = lines[i]
		if(
			line.kind === 'skip'
			|| columns(line.prefix + line.content, indentWidth) <= lineWidth
		) {
			continue
		}

		const hang = line.kind === 'list'
			? ' '.repeat(LIST_MARKER.exec(line.content)[0].length)
			: ''
		const [head, ...tail]
			= fill(words(line.content), line.prefix, line.prefix + hang, options)
		line.content = head.join(' ')
		let carry = tail.flat()
		let j = i + 1
		while(carry.length) {
			const next = lines[j]
			if(line.kind === 'list' || next?.kind !== 'text') {
				const prefix = line.prefix + hang
				const own = fill(carry, prefix, prefix, options).map(row => ({
					prefix,
					content: row.join(' '),
					kind: hang ? 'skip' : 'text'
				}))
				lines.splice(j, 0, ...own)
				break
			}

			const [merged, ...rest] = fill(
				[...carry, ...words(next.content)],
				next.prefix,
				next.prefix,
				options
			)
			next.content = merged.join(' ')
			carry = rest.flat()
			j++
		}
	}
}

// greedy fill: a word that would pass the width starts the next line; a word
// wider than the width keeps a line to itself
function fill(wordList, first, rest, { indentWidth, lineWidth }) {
	const rows = [[]]
	for(const word of wordList) {
		const row = rows.at(-1)
		const prefix = rows.length === 1 ? first : rest
		const wide = columns(prefix + [...row, word].join(' '), indentWidth)
		if(row.length && wide > lineWidth) {
			rows.push([word])
		} else {
			row.push(word)
		}
	}

	return rows
}

function words(content) {
	return content.split(/ +/).filter(Boolean)
}

// dprint's formatting of `source`, laid out at `room` columns; the optional
// `head` precedes it in the snippet, as with a chain link after `_`
function formatExpression(source, room, context, head = '') {
	return formatAfter(DECLARATION, source, room, context, head)
}

// dprint's formatting of the type `source`, laid out at `room` columns
function formatType(source, room, context) {
	return formatAfter(TYPE_DECLARATION, source, room, context)
}

function formatAfter(prefix, source, room, { options }, head = '') {
	const declaration = prefix + head
	// the declaration only widens the first line, so a later line that
	// overflows `room` is formatted again, narrower; at `room` they are exact
	let width = room + declaration.length
	for(;;) {
		let formatted
		try {
			formatted = options.formatSnippet(declaration + source, width)
		} catch{
			// dprint cannot format the snippet on its own, so keep its layout
			return
		}

		// dprint puts an expression it cannot fit after the `=` on a line of
		// its own, indented one level; that layout is the one hugging the `=`
		const broken = `${prefix.trimEnd()}\n\t${head}`
		assert(formatted.startsWith(declaration) || formatted.startsWith(broken))
		const expression = formatted.startsWith(declaration)
			? formatted.slice(declaration.length).trimEnd()
			: formatted.slice(broken.length).trimEnd().replaceAll('\n\t', '\n')
		const overflow = Math.max(
			0,
			...expression
				.split('\n')
				.slice(1)
				.map(line => columns(line, options.indentWidth) - room)
		)
		if(!overflow || width <= room) {
			return expression
		}

		width = Math.max(room, width - overflow)
	}
}

function openParen(call, text) {
	const open = text.indexOf('(', (call.typeArguments || call.callee).end)
	assert(open !== -1 && open < call.arguments[0].start)
	return open
}

function isCall(node) {
	return node.type === 'CallExpression' || node.type === 'NewExpression'
}

function isExpressionArrow(node) {
	return node.type === 'ArrowFunctionExpression' && node.expression
}

function isCollection(node) {
	return node.type === 'ObjectExpression' || node.type === 'ArrayExpression'
}

function isMultiLine(text, node) {
	return text.slice(node.start, node.end).includes('\n')
}

// a comment inside one of `nodes` moves with it, so it is not counted
function hasComment(comments, start, end, nodes = []) {
	return comments.some(comment => comment.start < end
	&& comment.end > start
	&& !nodes
		.some(node => node.start <= comment.start && comment.end <= node.end))
}

// content that moving to another indentation level would change
function hasFlatLines(root) {
	return [...walk(root)].some(({ node }) => {
		const raw = node.type === 'TemplateElement'
			? node.value.raw
			: node.type === 'Literal'
				? node.raw
				: ''
		return typeof raw === 'string' && raw.includes('\n')
	})
}

function dedent(text) {
	return text.replaceAll('\n\t', '\n')
}

// every line after the first, which the caller places
function indentLines(text, indent) {
	return text
		.split('\n')
		.map((line, i) => i && line ? indent + line : line)
		.join('\n')
}

function startsLine(text, position) {
	return !text.slice(lineStart(text, position), position).trim()
}

function leadingTabs(text, position) {
	return /^\t*/.exec(text.slice(lineStart(text, position)))[0].length
}

function lineStart(text, position) {
	return text.lastIndexOf('\n', position - 1) + 1
}

function columns(line, indentWidth) {
	const tabs = /^\t*/.exec(line)[0].length
	return tabs * indentWidth + line.length - tabs
}

// every node with its parent, parents first. The result is shared, so callers
// must copy it before changing it.
const walked = new WeakMap()
function walk(root) {
	if(!walked.has(root)) {
		const nodes = []
		visit(root, null)
		walked.set(root, nodes)

		function visit(node, parent) {
			if(Array.isArray(node)) {
				for(const child of node) {
					visit(child, parent)
				}

				return
			}

			if(!node || typeof node.type !== 'string') {
				return
			}

			nodes.push({ node, parent })
			for(const key of Object.keys(node)) {
				visit(node[key], node)
			}
		}
	}

	return walked.get(root)
}
