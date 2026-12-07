import assert from 'node:assert'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { diagnostics } from './lint-harness.mjs'

const plugin = fileURLToPath(
	new URL('../plugins/no-inline-composite-param.js', import.meta.url)
)
const config = `export default { jsPlugins: [${JSON.stringify(plugin)}], `
	+ "rules: { 'param-types/no-inline-composite-param': 'error' } }\n"

describe('no-inline-composite-param', () => {
	it('accepts named, generic, function and constructor types', () => {
		for(const code of [
			'function f() {}',
			'type Props = { a: string }\nfunction f(props: Props) {}',
			'function f(a: string, b: number, c: boolean) {}',
			'function f(a: string | number | null) {}',
			'function f(a: Record<string, string>) {}',
			'function f(a: [string, number]) {}',
			'function f<T extends { a: string }>(value: T) {}',
			'type P = { a: string }\nfunction f(p: P = { a: "x" }) {}',
			'type P = { a: string }\nfunction f({ a }: P) { return a }',
			'type P = { a: string }',
			'function f(callback: (x: number) => void) {}',
			'function f(callback: ((x: number) => void) | null) {}',
			'function f(callback: Base & ((x: number) => void)) {}',
			'function f(ctor: new () => Foo) {}',
			'function f(ctor: (new () => Foo) | null) {}',
			'function f(ctor: Base & (new () => Foo)) {}'
		]) {
			assert.equal(reports(code), 0, code)
		}
	})

	it('reports object types, however nested', () => {
		for(const code of [
			'function f(props: { a: string }) {}',
			'function f(props: ({ a: string })) {}',
			'function f(props: { a: string } | null) {}',
			'function f(props: { a: string } & Extra) {}',
			'function f(props: { a: string } | ((x: number) => void)) {}',
			'function f(props: { a: string } | (new () => Foo)) {}',
			'function f(props: { a: string } = { a: "x" }) {}',
			'function f<T>(props: { a: T }) {}',
			'function f(a: string, props: { a: string }) {}'
		]) {
			assert.equal(reports(code), 1, code)
		}
	})

	it('reports every kind of function', () => {
		for(const code of [
			'const f = (props: { a: string }) => props',
			'const f = function(props: { a: string }) { return props }',
			'class C { m(props: { a: string }) {} }',
			'interface I { m(props: { a: string }): void }',
			'declare function f(props: { a: string }): void'
		]) {
			assert.equal(reports(code), 1, code)
		}
	})

	it('reports each offending parameter', () => {
		assert
			.equal(reports('function f(a: { a: string }, b: { b: number }) {}'), 2)
	})
})

function reports(code) {
	return diagnostics(`${code}\n`, config)
		.filter(({ code }) => code.startsWith('param-types')).length
}
