import { fileURLToPath } from 'node:url'
import { defineConfig } from 'oxlint'

const noNestedTernaryPlugin
	= fileURLToPath(new URL('./plugins/no-nested-ternary.js', import.meta.url))
const dprintPlugin
	= fileURLToPath(new URL('./plugins/dprint-extended.mjs', import.meta.url))
const preferExpressionBodyPlugin = fileURLToPath(
	new URL('./plugins/prefer-expression-body.js', import.meta.url)
)
const testNamesPlugin
	= fileURLToPath(new URL('./plugins/test-names.js', import.meta.url))
const noInlineCompositeParamPlugin = fileURLToPath(
	new URL('./plugins/no-inline-composite-param.js', import.meta.url)
)
// oxlint resolves bare specifiers from the consuming config, where pnpm does not
// hoist these dependencies; resolve them from here instead
const stylisticPlugin
	= fileURLToPath(import.meta.resolve('@stylistic/eslint-plugin'))
const simpleImportSortPlugin
	= fileURLToPath(import.meta.resolve('eslint-plugin-simple-import-sort'))

export default defineConfig({
	plugins: ['typescript', 'unicorn', 'oxc'],
	jsPlugins: [
		{ name: '@stylistic', specifier: stylisticPlugin },
		{ name: 'simple-import-sort', specifier: simpleImportSortPlugin },
		noNestedTernaryPlugin,
		preferExpressionBodyPlugin,
		testNamesPlugin,
		noInlineCompositeParamPlugin,
		dprintPlugin
	],
	env: { browser: true },
	options: {
		// required for typescript/no-misused-promises, a type-aware rule
		typeAware: true,
		typeCheck: true
	},
	rules: {
		// dprint owns line breaks, indentation and spacing;
		// plugins/dprint-extended.mjs adds the house layout it cannot print
		// (docs/line-break-spec.md). Padding lines, import sorting and JSX
		// hygiene stay with the other plugins.
		'dprint/extended': ['error', {
			config: {
				lineWidth: 80,
				indentWidth: 2,
				useTabs: true,
				semicolons: 'asi',
				quoteStyle: 'preferSingle',
				'jsx.quoteStyle': 'preferSingle',
				trailingCommas: 'never',
				bracePosition: 'sameLine',
				useBraces: 'always',
				// breaks depend on width alone, never on the existing layout
				preferSingleLine: true,
				'conditionalExpression.useNestedIndentation': true,
				'conditionalType.useNestedIndentation': true,
				'conditionalType.linePerExpression': true,
				'binaryExpression.operatorPosition': 'nextLine',
				'binaryExpression.linePerExpression': true,
				'typeLiteral.separatorKind.singleLine': 'comma',
				'arrowFunction.useParentheses': 'maintain',
				spaceAfterControlFlowKeyword: false,
				'jsx.bracketPosition': 'sameLine',
				// simple-import-sort owns ordering
				'module.sortImportDeclarations': 'maintain',
				'module.sortExportDeclarations': 'maintain',
				'importDeclaration.sortNamedImports': 'maintain',
				'exportDeclaration.sortNamedExports': 'maintain'
			}
		}],
		'unicorn/no-array-for-each': 'error',
		'unicorn/empty-brace-spaces': 'error',
		'typescript/prefer-for-of': 'error',
		'unicorn/consistent-function-scoping': ['error', {
			checkArrowFunctions: false
		}],
		'unicorn/no-await-expression-member': 'error',
		'unicorn/no-lonely-if': 'error',
		'unicorn/no-object-as-default-parameter': 'error',
		'unicorn/prefer-array-find': 'error',
		'unicorn/prefer-array-some': 'error',
		'max-depth': ['error', 4],

		'eslint-plugin-simple-import-sort/imports': ['error', {
			// The default grouping, but with no blank lines.
			groups: [['^\\u0000', '^@?\\w', '^', '^\\.']]
		}],
		'eslint-plugin-simple-import-sort/exports': 'error',

		'typescript/no-misused-promises': ['error', {
			checksSpreads: true,
			checksVoidReturn: false,
			checksConditionals: true
		}],

		'typescript/prefer-optional-chain': ['error'],
		'typescript/no-unnecessary-type-assertion': ['error'],
		'typescript/no-unnecessary-type-constraint': ['error'],
		'typescript/no-redundant-type-constituents': ['error'],
		'typescript/no-inferrable-types': ['error'],

		'typescript/no-explicit-any': ['warn', { ignoreRestArgs: true }],

		// the formatter wraps everything it can; what is still too wide is a
		// string, JSX text or a word that cannot be split, and is reported
		'@stylistic/max-len': ['error', {
			code: 80,
			tabWidth: 2,
			ignoreUrls: true,
			ignoreTemplateLiterals: true,
			ignoreRegExpLiterals: true,
			// directive comments, and the `from '…'` line of an import or export
			ignorePattern: '^\\s*(?://|\\*)\\s*(?:eslint|oxlint|@ts-|#)'
				+ '|^\\s*(?:import|export|\\})[^\'"]*\\sfrom\\s+[\'"]'
		}],

		'typescript/no-unused-vars': ['error'],
		'typescript/consistent-type-imports': ['error'],

		'typescript/no-non-null-asserted-optional-chain': ['off'],
		'no-extra-boolean-cast': ['error'],

		'no-unneeded-ternary': ['error'],
		'max-nested-ternary/no-nested-ternary': ['error', { maxNestingDepth: 2 }],
		'arrow-body/prefer-expression': 'error',
		'test-names/fits-line': 'error',
		'test-names/prefer-it': 'error',
		'param-types/no-inline-composite-param': 'error',

		'no-constant-condition': ['error'],
		'no-constant-binary-expression': 'error',
		curly: [2, 'all'],
		'@stylistic/padding-line-between-statements': [
			'error',
			// listed before the `always` rules so a return after a block keeps
			// its blank line; `return` and `throw` are left alone
			{ blankLine: 'never', prev: '*', next: ['break', 'continue'] },
			{ blankLine: 'always', prev: 'function', next: '*' },
			{ blankLine: 'always', prev: 'block-like', next: '*' },
			{ blankLine: 'always', prev: 'import', next: 'block-like' }
		],

		// at most one blank line anywhere, and none just inside a block
		'@stylistic/no-multiple-empty-lines': ['error', {
			max: 1,
			maxBOF: 0,
			maxEOF: 0
		}],
		'@stylistic/padded-blocks': ['error', {
			blocks: 'never',
			classes: 'never',
			switches: 'never'
		}],

		eqeqeq: 'error',
		'func-names': ['error', 'never'],

		'func-style': ['error', 'declaration', { allowArrowFunctions: true }],

		'prefer-const': 'error',
		'prefer-arrow-callback': 'error',
		'simple-import-sort/imports': ['error', {
			groups: [
				[
					'^react',
					'^@?\\w',
					'^(components|modules|utils)(/.*|$)',
					'^\\u0000',
					'^\\.\\.(?!/?$)',
					'^\\.\\./?$',
					'^\\./(?=.*/)(?!/?$)',
					'^\\.(?!/?$)',
					'^\\./?$'
				]
			]
		}],

		'@stylistic/jsx-curly-brace-presence': ['error', {
			props: 'never',
			children: 'never'
		}],
		'@stylistic/jsx-self-closing-comp': 'error',
		'no-unused-vars': 'off'
	}
})
