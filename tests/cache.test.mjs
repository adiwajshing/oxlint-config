import assert from 'node:assert'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { createCache } from '../plugins/cache.mjs'

describe('cache', () => {
	let base, calls
	beforeEach(() => {
		base = mkdtempSync(join(tmpdir(), 'cache-'))
		calls = 0
	})
	afterEach(() => rmSync(base, { recursive: true }))

	it('computes once for unchanged text', () => {
		const cache = createCache(base, 'v1')
		assert.equal(cache.run('a.ts', 'abc', computes('ABC')), 'ABC')
		assert.equal(cache.run('a.ts', 'abc', computes('ABC')), 'ABC')
		// a new process reads what the first wrote
		const other = createCache(base, 'v1')
		assert.equal(other.run('a.ts', 'abc', computes('ABC')), 'ABC')
		assert.equal(calls, 1)
	})

	it('recomputes when the text changes, and keeps one entry per key', () => {
		const cache = createCache(base, 'v1')
		assert.equal(cache.run('a.ts', 'one', computes('one!')), 'one!')
		assert.equal(cache.run('a.ts', 'two', computes('two!')), 'two!')
		assert.equal(cache.run('a.ts', 'two', computes('two!')), 'two!')
		assert.equal(calls, 2)
		assert.equal(readdirSync(join(base, readdirSync(base)[0])).length, 1)
	})

	it('keeps files apart', () => {
		const cache = createCache(base, 'v1')
		assert.equal(cache.run('a.ts', 'x', () => 'a'), 'a')
		assert.equal(cache.run('b.ts', 'x', () => 'b'), 'b')
		assert.equal(cache.run('a.ts', 'x', () => assert.fail()), 'a')
	})

	it('remembers a result equal to the text, and an empty one', () => {
		const cache = createCache(base, 'v1')
		assert.equal(cache.run('a.ts', 'same', computes('same')), 'same')
		assert.equal(cache.run('a.ts', 'same', computes('same')), 'same')
		assert.equal(calls, 1)
		assert.equal(cache.run('b.ts', 'text', () => ''), '')
		assert.equal(cache.run('b.ts', 'text', () => assert.fail()), '')
	})

	it('discards entries of another signature', () => {
		createCache(base, 'v1').run('a.ts', 'x', () => 'old')
		const old = readdirSync(base)[0]
		const next = createCache(base, 'v2')
		assert.equal(next.run('a.ts', 'x', computes('new')), 'new')
		assert.equal(calls, 1)
		assert.equal(readdirSync(base).length, 1)
		assert(!existsSync(join(base, old)))
	})

	it('does not cache a failure', () => {
		const cache = createCache(base, 'v1')
		assert.throws(() => cache.run('a.ts', 'x', () => assert.fail('boom')))
		assert.equal(cache.run('a.ts', 'x', () => 'ok'), 'ok')
	})

	function computes(result) {
		return () => {
			calls++
			return result
		}
	}
})
