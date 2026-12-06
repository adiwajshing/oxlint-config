import assert from 'node:assert'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { assertFixed, assertUnchanged, diagnostics } from './lint-harness.mjs'

const plugin
	= fileURLToPath(new URL('../plugins/test-names.js', import.meta.url))
const rules = `export default { jsPlugins: [${JSON.stringify(plugin)}], `
	+ "rules: { 'test-names/fits-line': 'error', "
	+ "'test-names/prefer-it': 'error' } }\n"
const IMPORT = "import { it } from 'node:test'\n"
// `it('', async() => {` is 19 columns; the name takes the rest of the 80
const room = 80 - 19

describe('test-names', () => {
	describe('fits-line', () => {
		it('accepts a header of 80 columns and reports 81', () => {
			assert.equal(reports(`${IMPORT}${header('a'.repeat(room))}`), 0)
			assert.equal(reports(`${IMPORT}${header('a'.repeat(room + 1))}`), 1)
		})

		it('counts the indentation, a tab as two columns', () => {
			const name = 'a'.repeat(room - 2)
			assert.equal(reports(`${IMPORT}\t${header(name)}`), 0)
			assert.equal(reports(`${IMPORT}\t${header(name + 'a')}`), 1)
			assert.equal(reports(`${IMPORT}\t\t${header(name)}`), 1)
		})

		it('allows a longer name for a sync callback', () => {
			const name = 'a'.repeat(room + 5)
			assert.equal(reports(`${IMPORT}it('${name}', () => {})\n`), 0)
			assert.equal(reports(`${IMPORT}it('${name}a', () => {})\n`), 1)
		})

		it('counts dynamic names as they are written', () => {
			const name = 'a'.repeat(room)
			assert
				.equal(reports(`${IMPORT}it(\`${name} \${x}\`, async() => {})\n`), 1)
			assert.equal(reports(`${IMPORT}it('${name}' + x, async() => {})\n`), 1)
			assert.equal(reports(`${IMPORT}it('${name}' + 'a', async() => {})\n`), 1)
		})

		it('counts the options and an expression body', () => {
			const name = 'a'.repeat(room - 15)
			assert.equal(
				reports(`${IMPORT}it('${name}', { skip: true }, async() => {})\n`),
				1
			)
			assert.equal(reports(`${IMPORT}it('${name}', async() => 1)\n`), 0)
		})

		it('measures a header the formatter has broken', () => {
			const name = 'a'.repeat(room + 1)
			assert.equal(
				reports(`${IMPORT}it(\n\t'${name}',\n\tasync() => {\n\t}\n)\n`),
				1
			)
			assert.equal(
				reports(
					`${IMPORT}it(\n\t'${'a'.repeat(room)}',\n\tasync() => {\n\t}\n)\n`
				),
				0
			)
		})

		it('checks it.skip, it.only and the test import', () => {
			const long = `'${'a'.repeat(room + 1)}'`
			assert.equal(reports(`${IMPORT}it.skip(${long}, () => {})\n`), 1)
			assert.equal(reports(`${IMPORT}it.only(${long}, async() => {})\n`), 1)
			assert.equal(
				reports(
					`import { test } from 'node:test'\ntest(${long}, async() => {})\n`
				),
				2 // and prefer-it, on the import
			)
		})

		it('checks a default import', () => {
			const long = `'${'a'.repeat(room + 1)}'`
			assert.equal(
				reports(`import test from 'node:test'\ntest(${long}, async() => {})\n`),
				2 // and prefer-it, on the import
			)
		})

		it('leaves other functions alone', () => {
			const long = 'a'.repeat(100)
			assert.equal(reports(`function it() {}\nit('${long}')\n`), 0)
			assert.equal(
				reports(`import { it } from 'other'\nit('${long}', async() => {})\n`),
				0
			)
		})
	})

	describe('prefer-it', () => {
		it('renames test to it, in the import and every call', () => {
			assertFixed(
				`import { test } from 'node:test'\n`
					+ `test('a', () => {})\ntest.skip('b', () => {})\n`,
				`import { it } from 'node:test'\n`
					+ `it('a', () => {})\nit.skip('b', () => {})\n`,
				rules
			)
		})

		it('drops test when it is imported already', () => {
			assertFixed(
				`import { describe, it, test } from 'node:test'\n`
					+ `test('a', () => {})\nit('b', () => {})\n`,
				`import { describe, it } from 'node:test'\n`
					+ `it('a', () => {})\nit('b', () => {})\n`,
				rules
			)
			assertFixed(
				`import { test, it } from 'node:test'\ntest('a', () => {})\n`,
				`import { it } from 'node:test'\nit('a', () => {})\n`,
				rules
			)
		})

		it('renames a default import', () => {
			assertFixed(
				"import test from 'node:test'\ntest('a', () => {})\n",
				"import { it } from 'node:test'\nit('a', () => {})\n",
				rules
			)
			assertFixed(
				"import test, { describe } from 'node:test'\ntest('a', () => {})\n",
				"import { it, describe } from 'node:test'\nit('a', () => {})\n",
				rules
			)
			assertFixed(
				"import test, { it } from 'node:test'\ntest('a', () => {})\n",
				"import { it } from 'node:test'\nit('a', () => {})\n",
				rules
			)
			assertUnchanged("import it from 'node:test'\nit('a', () => {})\n", rules)
		})

		it('renames a test used inside a nested scope', () => {
			assertFixed(
				`import { test } from 'node:test'\n`
					+ `function suite() {\n\ttest('a', () => {})\n}\n`,
				`import { it } from 'node:test'\n`
					+ `function suite() {\n\tit('a', () => {})\n}\n`,
				rules
			)
		})

		it('leaves a test from another module and an existing it alone', () => {
			assertUnchanged(
				`import { test } from '@playwright/test'\ntest('a', () => {})\n`,
				rules
			)
			assertUnchanged(
				`import { it as other } from 'other'\nimport { test } from 'node:test'\n`
					+ `const it = 1\ntest('a', () => {})\n`,
				rules
			)
		})
	})
})

function reports(source) {
	return diagnostics(source, rules).length
}

function header(name) {
	return `it('${name}', async() => {})\n`
}
