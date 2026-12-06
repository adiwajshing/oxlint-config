import assert from 'node:assert'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const oxlint
	= fileURLToPath(new URL('../node_modules/.bin/oxlint', import.meta.url))

// runs the rule, or the whole house config, through oxlint, as a project would
export function lint(source, config) {
	// inside the package, so the config's bare plugin specifiers resolve
	const dir = mkdtempSync(join(root, '.lint-'))
	try {
		const file = join(dir, 'a.ts')
		writeFileSync(file, source)
		writeFileSync(join(dir, 'oxlint.config.mjs'), config)
		// a fix can expose another, so lint until it settles
		let previous
		for(let i = 0; i < 5 && readFileSync(file, 'utf8') !== previous; i++) {
			previous = readFileSync(file, 'utf8')
			const { stdout, stderr } = spawnSync(
				oxlint,
				['-c', 'oxlint.config.mjs', '--fix', 'a.ts'],
				{ cwd: dir, encoding: 'utf8' }
			)
			// a crashing plugin or a config that fails to load leaves the file as
			// it was
			assert(!/Error running JS plugin|Failed to/.test(stdout + stderr))
		}

		return readFileSync(file, 'utf8')
	} finally {
		rmSync(dir, { recursive: true })
	}
}

export function assertFixed(input, expected, config) {
	const output = lint(input, config)
	assert.equal(output, expected)
	assert.equal(lint(output, config), output)
}

export function assertUnchanged(input, config) {
	assert.equal(lint(input, config), input)
}

// what the config reports for `source`, without fixing anything
export function diagnostics(source, config) {
	const dir = mkdtempSync(join(root, '.lint-'))
	try {
		writeFileSync(join(dir, 'a.ts'), source)
		writeFileSync(join(dir, 'oxlint.config.mjs'), config)
		const { stdout, stderr } = spawnSync(
			oxlint,
			['-c', 'oxlint.config.mjs', '-f', 'json', 'a.ts'],
			{ cwd: dir, encoding: 'utf8' }
		)
		assert(!/Error running JS plugin|Failed to/.test(stdout + stderr))
		return JSON.parse(stdout).diagnostics
	} finally {
		rmSync(dir, { recursive: true })
	}
}
