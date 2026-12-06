import assert from 'node:assert'
import { createHash } from 'node:crypto'
import {
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync
} from 'node:fs'
import { join } from 'node:path'

// Formatting a file costs tens of milliseconds to seconds, and most files are
// unchanged between runs. One entry per key, which holds the result for the
// text last seen, so the cache never outgrows the repository. `signature`
// names everything the result depends on besides the key and the text: an
// entry written under another signature is never read, and is deleted.
// ponytail: two runs with different signatures at once delete each other's
// entries; both stay correct, only slower. Share one signature per checkout.
export function createCache(base, signature) {
	const dir = join(base, hash(signature))
	let prepared = false
	return { run }

	function run(key, text, compute) {
		const entry = join(dir, hash(key))
		const textHash = hash(text)
		const stored = read(entry)
		if(stored?.startsWith(textHash + '\n')) {
			const result = stored.slice(textHash.length + 1)
			// `=` is the text itself, `+` is followed by the result
			return result[0] === '=' ? text : result.slice(1)
		}

		const computed = compute()
		prepare()
		// renamed into place, so a reader never sees half an entry
		const temporary = `${entry}.${process.pid}`
		try {
			writeFileSync(
				temporary,
				`${textHash}\n${computed === text ? '=' : '+' + computed}`
			)
			renameSync(temporary, entry)
		} catch(error) {
			// another signature's run deleted the directory; the result is good
			assert.equal(error.code, 'ENOENT', error)
		}

		return computed
	}

	function prepare() {
		if(prepared) {
			return
		}

		mkdirSync(dir, { recursive: true })
		for(const name of readdirSync(base)) {
			if(name !== hash(signature)) {
				rmSync(join(base, name), { recursive: true, force: true })
			}
		}

		prepared = true
	}
}

function read(entry) {
	try {
		return readFileSync(entry, 'utf8')
	} catch(error) {
		assert.equal(error.code, 'ENOENT', error)
	}
}

function hash(text) {
	return createHash('md5').update(text).digest('hex')
}
