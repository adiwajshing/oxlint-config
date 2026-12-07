// A parameter typed with an inline object literal type, alone or inside a
// union, intersection or parentheses, is reported: name the type.
// Function and constructor types (`callback: (x: number) => void`,
// `ctor: new () => Foo`) are fine.

const noInlineCompositeParam = {
	meta: {
		type: 'suggestion',
		docs: {
			description: 'Extract an inline object parameter type into a named type'
		},
		schema: [],
		messages: {
			extract: 'Extract this inline composite parameter type into a named '
				+ 'type'
		}
	},
	create(context) {
		function check(node) {
			for(const param of node.params) {
				const annotation = typeAnnotationOf(param)
				if(annotation && isCompositeType(annotation.typeAnnotation)) {
					context.report({ node: annotation, messageId: 'extract' })
				}
			}
		}

		return {
			FunctionDeclaration: check,
			FunctionExpression: check,
			ArrowFunctionExpression: check,
			TSDeclareFunction: check,
			TSEmptyBodyFunctionExpression: check,
			TSMethodSignature: check
		}
	}
}

function isCompositeType(node) {
	if(node.type === 'TSTypeLiteral') {
		return true
	}

	if(node.type === 'TSUnionType' || node.type === 'TSIntersectionType') {
		return node.types.some(isCompositeType)
	}

	return node.type === 'TSParenthesizedType'
		&& isCompositeType(node.typeAnnotation)
}

function typeAnnotationOf(param) {
	return (param.type === 'AssignmentPattern' ? param.left : param)
		.typeAnnotation
}

export default {
	meta: { name: 'param-types' },
	rules: { 'no-inline-composite-param': noInlineCompositeParam }
}
