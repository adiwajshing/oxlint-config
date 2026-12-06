import { describe, it } from 'node:test'
import { assertFixed } from './lint-harness.mjs'

const config
	= "import config from '../oxlint.config.mjs'\n" + 'export default config\n'

describe('blank lines', () => {
	it('collapses a run of blank lines', () => {
		assertFixed(
			'const a = 1\n\n\n\nconst b = 2\n',
			'const a = 1\n\nconst b = 2\n',
			config
		)
	})

	it('drops blank lines at the top and bottom of a file', () => {
		assertFixed('\n\nconst a = 1\n\n\n', 'const a = 1\n', config)
	})

	it('drops blank lines that open or close a function body', () => {
		assertFixed(
			'function f() {\n\n\tconst a = 1\n\n\treturn a\n\n}\n',
			'function f() {\n\tconst a = 1\n\n\treturn a\n}\n',
			config
		)
	})

	it('drops a blank line before break and continue', () => {
		assertFixed(
			'for(;;) {\n\tx()\n\n\tcontinue\n}\n',
			'for(;;) {\n\tx()\n\tcontinue\n}\n',
			config
		)
		assertFixed(
			'switch(x) {\n\tcase 1:\n\t\ty()\n\n\t\tbreak\n}\n',
			'switch(x) {\n\tcase 1:\n\t\ty()\n\t\tbreak\n}\n',
			config
		)
	})

	it('keeps a blank line before return and throw', () => {
		assertFixed(
			'function f() {\n\tconst a = 1\n\n\treturn a\n}\n',
			'function f() {\n\tconst a = 1\n\n\treturn a\n}\n',
			config
		)
		assertFixed(
			'function f() {\n\tx()\n\n\tthrow new Error()\n}\n',
			'function f() {\n\tx()\n\n\tthrow new Error()\n}\n',
			config
		)
		assertFixed(
			'function f() {\n\tif(x) {\n\t\tx()\n\t}\n\n\treturn 1\n}\n',
			'function f() {\n\tif(x) {\n\t\tx()\n\t}\n\n\treturn 1\n}\n',
			config
		)
	})

	it('drops them from an arrow body, class and switch', () => {
		assertFixed(
			'const f = async() => {\n\n\treturn 1\n\n}\n',
			'const f = async() => {\n\treturn 1\n}\n',
			config
		)
		assertFixed(
			'class A {\n\n\ta = 1\n\n}\n',
			'class A {\n\ta = 1\n}\n',
			config
		)
		assertFixed(
			'switch(x) {\n\n\tcase 1:\n\t\tbreak\n\n}\n',
			'switch(x) {\n\tcase 1:\n\t\tbreak\n}\n',
			config
		)
	})

	it('keeps a single blank line', () => {
		assertFixed(
			'const a = 1\n\nconst b = 2\n',
			'const a = 1\n\nconst b = 2\n',
			config
		)
	})
})
