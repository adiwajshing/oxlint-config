import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as harness from './lint-harness.mjs'

const plugin = fileURLToPath(
	new URL('../plugins/prefer-expression-body.js', import.meta.url)
)
const houseConfig
	= fileURLToPath(new URL('../oxlint.config.mjs', import.meta.url))

const rule = `export default { jsPlugins: [${JSON.stringify(plugin)}], `
	+ "rules: { 'arrow-body/prefer-expression': 'error' } }\n"
const house = `export { default } from ${JSON.stringify(houseConfig)}\n`

describe('prefer-expression-body', () => {
	it('unwraps a single assignment in a promise handler', () => {
		assertFixed(
			'buf.push(frame).then(() => {\n\tdone = true\n})\n',
			'buf.push(frame).then(() => done = true)\n'
		)
		assertFixed(
			'buf.push(frame).catch(() => {\n\tresolution[1] = true\n})\n',
			'buf.push(frame).catch(() => resolution[1] = true)\n'
		)
	})

	it('unwraps a single call in a handler or array callback', () => {
		assertFixed(
			'promise.then(value => {\n\tlog(value)\n})\n',
			'promise.then(value => log(value))\n'
		)
		assertFixed(
			'items.map(item => {\n\tprepare(item)\n})\n',
			'items.map(item => prepare(item))\n'
		)
		assertFixed(
			'promise.then(() => {\n\tcontroller?.close()\n})\n',
			'promise.then(() => controller?.close())\n'
		)
	})

	it('unwraps the mapper of Array.from and Array.fromAsync', () => {
		assertFixed(
			'Array.fromAsync(readable, frame => {\n\toutput.push(frame)\n})\n',
			'Array.fromAsync(readable, frame => output.push(frame))\n'
		)
	})

	it('parenthesises a destructuring assignment', () => {
		assertFixed(
			'promise.then(value => {\n\t({ a, b } = value)\n})\n',
			'promise.then(value => ({ a, b } = value))\n'
		)
	})

	it('drops the semicolon of the statement', () => {
		assertFixed(
			'promise.then(() => {\n\tdone = true;\n})\n',
			'promise.then(() => done = true)\n'
		)
	})

	it('keeps a callback whose result is not used', () => {
		assertUnchanged(
			'items.forEach(item => {\n\tseen = item\n})\n'
				+ 'new Promise(resolve => {\n\twake = resolve\n})\n'
				+ "emitter.on('event', () => {\n\tready = true\n})\n"
				+ 'promise.finally(() => {\n\tcleanup()\n})\n'
				+ 'setTimeout(() => {\n\tdone = true\n}, 10)\n'
		)
	})

	it('keeps a block that is not a lone assignment or call', () => {
		assertUnchanged(
			'promise.then(() => {\n\tdone = true\n\tlog()\n})\n'
				+ 'promise.then(() => {\n\treturn value\n})\n'
				+ "promise.then(() => {\n\tthrow new Error('no')\n})\n"
				+ 'promise.then(() => {\n\tcounter++\n})\n'
				+ 'promise.then(() => {})\n'
		)
	})

	it('keeps a block with a comment', () => {
		assertUnchanged('promise.then(() => {\n\t// why\n\tdone = true\n})\n')
	})

	it('keeps an async arrow', () => {
		assertUnchanged('promise.then(async() => {\n\tdone = true\n})\n')
	})

	it('keeps a callback that is not a direct argument of a method', () => {
		assertUnchanged(
			'const handler = () => {\n\tdone = true\n}\n'
				+ 'then(() => {\n\tdone = true\n})\n'
				+ "promise['then'](() => {\n\tdone = true\n})\n"
				+ 'promise[then](() => {\n\tdone = true\n})\n'
				+ 'Observable.from(source, () => {\n\tdone = true\n})\n'
				+ 'Array.of(() => {\n\tdone = true\n})\n'
				+ 'Array.from(() => {\n\tdone = true\n})\n'
		)
	})
})

describe('house config: no extra parentheses', () => {
	it('unwraps a parenthesised arrow body', () => {
		assertFixed(
			'export const f = () => (value)\n',
			'export const f = () => value\n',
			house
		)
		assertFixed(
			'items.map(item => (\n\tnew Thing(item, {\n\t\ta: 1\n\t})\n))\n',
			'items.map(item => new Thing(item, { a: 1 }))\n',
			house
		)
	})

	it('unwraps one nested in a call without losing a bracket', () => {
		assertFixed(
			'export const f = async(rs, req) => await Promise.all(rs.map(\n'
				+ 'async({ navbar }) => (\n'
				+ '\t!navbar?.canRender || await navbar.canRender(req)\n'
				+ ')\n))\n',
			'export const f = async(rs, req) => await Promise.all(\n'
				+ '\trs.map(\n'
				+ '\t\tasync({ navbar }) => '
				+ '!navbar?.canRender || await navbar.canRender(req)\n'
				+ '\t)\n)\n',
			house
		)
	})

	it('keeps what an arrow body needs, and its comment', () => {
		assertUnchanged('export const o = () => ({ a: 1 })\n', house)
		assertUnchanged('export const s = () => (a(), b())\n', house)
		assertUnchanged('export const b = () => ({}.x)\n', house)
		assertFixed(
			'export const c = () => (/* why */ value)\n',
			'export const c = () => /* why */ value\n',
			house
		)
	})

	it('keeps parentheses anywhere but around an arrow body', () => {
		assertUnchanged('export const ok = a && (b || c)\n', house)
		assertUnchanged('export const pick = x => (x ? 1 : 2)\n', house)
		assertUnchanged('export const add = a => (b => a + b)\n', house)
		assertUnchanged('export const o = fn(...(a ? b : c))\n', house)
		assertUnchanged('export const v = (cache ||= {})\n', house)
		assertUnchanged('export const w = { ...(await load()) }\n', house)
	})
})

function assertFixed(input, expected, config = rule) {
	harness.assertFixed(input, expected, config)
}

function assertUnchanged(input, config = rule) {
	harness.assertUnchanged(input, config)
}
