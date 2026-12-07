# Oxlint Config

A fairly strict typescript lint and format configuration. The goal is for the code to be fully deterministic (apart from placing empty lines between blocks). Very useful when working with agents, so code style isn't a distraction. The package is still a WIP, so expect formatting changes as the rules are refined. If you don't like the exact style, fork and do your own thing.

To use in your project:
```
npm i git+https://github.com/adiwajshing/oxlint-config oxlint tsrs --save-dev
```

You can use `oxlint-tsgolint` instead of  `tsrs` if you prefer; install only one of the two.

Create an `oxlint.config.ts`:

```ts
import { defineConfig } from 'oxlint'
import config from '@adiwajshing/oxlint-config/oxlint'

export default defineConfig({
	extends: [config],
	options: {
		// required if you use type-aware rules (e.g. no-misused-promises);
		// also requires the `tsrs` (or `oxlint-tsgolint`) package
		typeAware: true,
	},
})
```

Run `npx oxlint` to lint. `npm run lint:fix` applies available fixes, including
import sorting and supported stylistic fixes.

## Vibe Code Notice

All the plugins here were written by the generous use of clankers: Sonnet 5.5 and Deepseek 4.1 Flash. I've not reviewed the code myself, because the quality of the code here isn't really a concern, as it's not serving any production purpose. When the clankers confuse themselves with their own slop, I'll step in. Pls read code in production tho 🙏

It's fairly performant too, with `tsrs` -- a 150k line (warmed cache) project takes ~3s to lint on a M2 Macbook pro with 4 threads.

## ESLint

To use the old `eslint` config, use the `eslint` branch:
```
npm i git+https://github.com/adiwajshing/oxlint-config#eslint eslint --save-dev
```

This config was ported from ESLint to Oxlint using LLM support. The work was verified, and reviewed by myself.

## Notes

I end up spending a lot of time formatting code so it looks pleasing to me, but no shit that's quite a waste of time, especially with agents running amock. The custom plugins are an attempt to automate that process.
Most of the design of this package is to greedily format lines, each piece of code must be stretched to the maximum line length, and then broken into multiple lines based on the layout rules. You can find a list of these rules [here](docs/line-break-spec.md).

Here's a brief on each of the custom plugins:

### `dprint/extended` ([plugins/dprint-extended.mjs](plugins/dprint-extended.mjs))

Most of the important stuff lives here. Wraps `@ben_12/eslint-plugin-dprint` and runs dprint's output through a post-processor that applies layout dprint can't do (specified in the spec): hugged arguments, wrapped comments, forced starting a line w operator and so on. Results are cached in `node_modules/.cache`. Autofixable.

```ts
// fails
const canSend = connection.isOpen &&
  session.hasValidToken &&
  !queue.isPaused &&
  retries < MAX_RETRIES &&
  payload.size < limit

// passes
const canSend = connection.isOpen
	&& session.hasValidToken
	&& !queue.isPaused
	&& retries < MAX_RETRIES
	&& payload.size < limit

// fails: the arguments break even though the value fits on the next line
const { rows: phones } = await ctx.pg.query(
	'SELECT id FROM calls.phones WHERE org = 1'
)

// passes
const { rows: phones }
	= await ctx.pg.query('SELECT id FROM calls.phones WHERE org = 1')

// fails: a long chain is not laid out one link per line
const r = await fetch(url).then(res => res.json()).then(data => data.items.filter(Boolean)).catch(handle)

// passes
const r = await fetch(url)
	.then(res => res.json())
	.then(data => data.items.filter(Boolean))
	.catch(handle)

// fails: long parameters are not packed onto one line
function sipConfig(
	endpointId: string,
	auth?: { username: string, password: string }
) {}

// passes
function sipConfig(
	endpointId: string, auth?: { username: string, password: string }
) {}

// fails: long ternaries are not broken at ? and :
const label = isBuiltinProvider(spec.id) ? spec.metadata === undefined : spec.metadata !== undefined

// passes
const label = isBuiltinProvider(spec.id)
	? spec.metadata === undefined
	: spec.metadata !== undefined
```

### `max-nested-ternary/no-nested-ternary`

Allows ternaries to nest up to `maxNestingDepth` levels (default 2) within a function, instead of banning them outright like ESLint's `no-nested-ternary`.

```ts
// fails (depth 3)
const n = a ? 1 : b ? 2 : c ? 3 : d ? 4 : 5

// passes
const n = a ? 1 : b ? 2 : c ? 3 : 4
```

### `arrow-body/prefer-expression`

Collapses a single-statement block body into an expression body when the callback's result is used (`then`, `catch`, `map`, `filter`, `reduce`, `Array.from`'s mapper, etc.). Callbacks whose result is discarded, like `forEach`, are left alone. Autofixable.

```ts
// fails
promise.then(res => {
	setResult(res)
})

// passes
promise.then(res => setResult(res))
```

### `param-types/no-inline-composite-param`

Bans parameters typed with an inline object literal type, alone or inside a union, intersection or parentheses. Name the type instead. Function types, constructor types, named types, `Record<…>` and tuples are fine.

```ts
// fails
function send(props: { to: string, body: string }) {}

// passes
type SendProps = { to: string, body: string }
function send(props: SendProps) {}
function on(callback: (x: number) => void) {}
```

### `test-names/fits-line` and `test-names/prefer-it`

Only look at `it` and `test` imported from `node:test`.

`fits-line` requires the test header, `it('name', async() => {`, to fit on one line so the formatter never breaks it. `prefer-it` bans `tes	t` in favour of `it`, and rewrites the import and every usage (autofixable). Very useful as agents write horrendously verbose test names. Autofixable if the name isn't too long to fit on one line.

```ts
// fails
import test from 'node:test'

test('a name so long that the header of the test cannot possibly fit within the line', async() => {
	await run()
})

// passes
import { it } from 'node:test'

it('has a short name', async() => {
	await run()
})
```

### Tests

[Tests](tests) are present too, they're based on another package being worked on. It served as testing ground for the plugins.
