const DEFAULT_MAX_NESTING_DEPTH = 2

function isFunctionNode(node) {
	return (
		node.type === 'FunctionDeclaration'
		|| node.type === 'FunctionExpression'
		|| node.type === 'ArrowFunctionExpression'
	)
}

function getNestingDepth(node) {
	let depth = 0
	let current = node.parent

	while(current && !isFunctionNode(current)) {
		if(current.type === 'ConditionalExpression') {
			depth++
		}

		current = current.parent
	}

	return depth
}

const noNestedTernary = {
	meta: {
		type: 'suggestion',
		docs: {
			description: 'Limit the nesting depth of ternary expressions'
		},
		schema: [
			{
				type: 'object',
				properties: {
					maxNestingDepth: {
						type: 'integer',
						minimum: 0
					}
				},
				additionalProperties: false
			}
		],
		messages: {
			tooDeep:
				'Nested ternary depth of {{depth}} exceeds the maximum of '
				+ '{{max}}.'
		}
	},
	create(context) {
		const max =
			context.options[0]?.maxNestingDepth ?? DEFAULT_MAX_NESTING_DEPTH

		return {
			ConditionalExpression(node) {
				const depth = getNestingDepth(node)

				if(depth === max + 1) {
					context.report({
						node,
						messageId: 'tooDeep',
						data: { depth, max }
					})
				}
			}
		}
	}
}

export default {
	meta: {
		name: 'max-nested-ternary'
	},
	rules: {
		'no-nested-ternary': noNestedTernary
	}
}
