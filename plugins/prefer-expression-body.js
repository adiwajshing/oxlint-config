// `() => { x = 1 }` -> `() => x = 1` where the callback's result is used.
// Types are not available to JS plugins, so "the return type is not void" is
// approximated by the callbacks whose result is consumed: promise handlers and
// the array methods that read what the callback returns.

const USED_RESULT_METHODS = new Set([
	'then',
	'catch',
	'map',
	'flatMap',
	'filter',
	'find',
	'findLast',
	'findIndex',
	'findLastIndex',
	'some',
	'every',
	'reduce',
	'reduceRight',
	'sort',
	'toSorted'
])
// the mapper is the second argument
const MAPPER_FACTORIES = new Set(['from', 'fromAsync'])

const preferExpressionBody = {
	meta: {
		type: 'suggestion',
		docs: {
			description: 'Use an expression body for an arrow whose result is used '
				+ 'and whose block holds a single assignment or call'
		},
		fixable: 'code',
		schema: [],
		messages: {
			expression: 'The block holds one statement and the result is not '
				+ 'void; use an expression body.'
		}
	},
	create(context) {
		const { sourceCode } = context
		return {
			ArrowFunctionExpression(node) {
				const { body, async, parent } = node
				if(async || body.type !== 'BlockStatement' || body.body.length !== 1) {
					return
				}

				const [statement] = body.body
				if(
					statement.type !== 'ExpressionStatement'
					|| !isAssignmentOrCall(statement.expression)
					|| sourceCode.getCommentsInside(body).length
					|| !usesResult(node, parent)
				) {
					return
				}

				// the statement keeps the parentheses of `({ a } = b)`
				const text = sourceCode.getText(statement).replace(/;$/, '')
				context.report({
					node: body,
					messageId: 'expression',
					fix: fixer => fixer.replaceText(body, text)
				})
			}
		}
	}
}

export default {
	meta: { name: 'arrow-body' },
	rules: { 'prefer-expression': preferExpressionBody }
}

function isAssignmentOrCall(expression) {
	const { type } = expression
	return type === 'AssignmentExpression'
		|| type === 'CallExpression'
		|| (type === 'ChainExpression'
			&& expression.expression.type === 'CallExpression')
}

// the arrow is a callback argument whose return value the callee uses
function usesResult(arrow, parent) {
	if(parent.type !== 'CallExpression') {
		return false
	}

	const { callee, arguments: args } = parent
	if(callee.type !== 'MemberExpression' || callee.computed) {
		return false
	}

	const { name } = callee.property
	return (USED_RESULT_METHODS.has(name) && args.includes(arrow))
		|| (MAPPER_FACTORIES.has(name)
			&& callee.object.name === 'Array'
			&& args[1] === arrow)
}
