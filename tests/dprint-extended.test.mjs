import assert from 'node:assert'
import { createRequire } from 'node:module'
import { describe, it } from 'node:test'
import config from '../oxlint.config.mjs'
import { layout } from '../plugins/dprint-extended.mjs'

const { format } = createRequire(import.meta.url)(
	'@ben_12/eslint-plugin-dprint/dist/lib/dprint/dprint.js'
)
const dprintConfig = config.rules['dprint/extended'][1].config
const filename = '/test/a.ts'

describe('dprint layout', () => {
	describe('arguments', () => {
		it('puts each argument on its own line when the call cannot fold', () => {
			assertLayout(
				`await createField.run({ name: field.name, validation: JSON.stringify(field.validation), id: 1 }, pg)`,
				`await createField.run(
	{ name: field.name, validation: JSON.stringify(field.validation), id: 1 },
	pg
)`
			)
		})

		it('hugs a first-argument object that does not fit flat', () => {
			assertLayout(
				`await createField.run({ name: field.name, validation: JSON.stringify(field.validation), extra: somethingElse.value }, pg)`,
				`await createField.run({
	name: field.name,
	validation: JSON.stringify(field.validation),
	extra: somethingElse.value
}, pg)`
			)
		})

		it('hugs a first-argument array that does not fit flat', () => {
			assertLayout(
				`register([firstEntryWithALongName, secondEntryWithALongName, thirdEntryWithALongName, fourth], 'name')`,
				`register([
	firstEntryWithALongName,
	secondEntryWithALongName,
	thirdEntryWithALongName,
	fourth
], 'name')`
			)
		})

		it('hugs a first-argument object followed by a flat object', () => {
			assertLayout(
				`const readable = new ReadableStream<AudioFrame>({ async pull(controller) { work(controller) }, cancel: () => { queue = [] } }, { highWaterMark: 0 })`,
				`const readable = new ReadableStream<AudioFrame>({
	async pull(controller) {
		work(controller)
	},
	cancel: () => {
		queue = []
	}
}, { highWaterMark: 0 })`
			)
		})

		it('does not hug a first object when the rest is too wide', () => {
			assertLayout(
				`register({ firstKeyWithALongName: 1, secondKeyWithALongName: 2, thirdKeyWithALongName: 3 }, 'some long string literal that fills the closing line xxxxxxxxxxxxxxxxxxxxxxxx')`,
				`register(
	{
		firstKeyWithALongName: 1,
		secondKeyWithALongName: 2,
		thirdKeyWithALongName: 3
	},
	'some long string literal that fills the closing line xxxxxxxxxxxxxxxxxxxxxxxx'
)`
			)
		})

		it('hugs a first object under a broken assignment', () => {
			assertLayout(
				`export const aVeryLongRegistrationNameThatUsesUpMuchOfTheLineWidthXXXXXXXXXXXXXXXX = register({ firstKeyWithALongName: 1, secondKeyWithALongName: 2, thirdKeyWithALongName: 3 }, 'name')`,
				`export const aVeryLongRegistrationNameThatUsesUpMuchOfTheLineWidthXXXXXXXXXXXXXXXX
	= register({
		firstKeyWithALongName: 1,
		secondKeyWithALongName: 2,
		thirdKeyWithALongName: 3
	}, 'name')`
			)
		})

		it('does not hug a first object after a too-wide call line', () => {
			assertLayout(
				`aVeryLongFunctionNameThatUsesUpTheWholeLineWidthAndThenSomeMoreXXXXXXXXXXXXXXXXX({ firstKeyWithALongName: 1, secondKeyWithALongName: 2, thirdKeyWithALongName: 3 }, 'name')`,
				`aVeryLongFunctionNameThatUsesUpTheWholeLineWidthAndThenSomeMoreXXXXXXXXXXXXXXXXX(
	{
		firstKeyWithALongName: 1,
		secondKeyWithALongName: 2,
		thirdKeyWithALongName: 3
	},
	'name'
)`
			)
		})

		it('does not hug a first-argument object before a multi-line call', () => {
			assertLayout(
				`register({ firstKeyWithALongName: 1, secondKeyWithALongName: 2, thirdKeyWithALongName: 3 }, buildTheSecond(firstOfThemWithAVeryLongName, secondOfThemWithAVeryLongName, thirdOfThemWithAVeryLongNameThree))`,
				`register(
	{
		firstKeyWithALongName: 1,
		secondKeyWithALongName: 2,
		thirdKeyWithALongName: 3
	},
	buildTheSecond(
		firstOfThemWithAVeryLongName,
		secondOfThemWithAVeryLongName,
		thirdOfThemWithAVeryLongNameThree
	)
)`
			)
		})

		it('does not hug a multi-line object after the first argument', () => {
			assertLayout(
				`await createField.run(first, { name: field.name, validation: JSON.stringify(field.validation), extra: somethingElse.value }, pg)`,
				`await createField.run(
	first,
	{
		name: field.name,
		validation: JSON.stringify(field.validation),
		extra: somethingElse.value
	},
	pg
)`
			)
		})

		it('lays out arrays and a middle object the same way', () => {
			assertLayout(
				`await assertSomethingLong(first, [{ name: 'Customer score', validation: 1 }, { name: 'b' }], last)`,
				`await assertSomethingLong(
	first,
	[{ name: 'Customer score', validation: 1 }, { name: 'b' }],
	last
)`
			)
		})

		it('keeps a last-argument object hugged when it does not fit flat', () => {
			assertLayout(
				`const x = createClient(pglite as unknown as PgClientLike, { config: { role: null, search_path: 'app', org: orgId, extra: somethingElse.value } })`,
				`const x = createClient(pglite as unknown as PgClientLike, {
	config: {
		role: null,
		search_path: 'app',
		org: orgId,
		extra: somethingElse.value
	}
})`
			)
		})

		it('puts a last-argument object or array on its own line', () => {
			assertLayout(
				`assert.deepEqual(phones.map(phone => phone.providerType), ['exotel', 'exotel', 'node', 'exotel', 'node'])`,
				`assert.deepEqual(
	phones.map(phone => phone.providerType),
	['exotel', 'exotel', 'node', 'exotel', 'node']
)`
			)
			assertLayout(
				`foo(aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa, { alpha: 'aaaaaaaaaaaaaaaa', beta: 'bbbbbbbbbbbbbbbbbbbb', c: 1 })`,
				`foo(
	aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa,
	{ alpha: 'aaaaaaaaaaaaaaaa', beta: 'bbbbbbbbbbbbbbbbbbbb', c: 1 }
)`
			)
		})

		it('puts a sole object or array argument on its own line', () => {
			assertLayout(
				`it('x', async() => { await assertProvider({ name, type: 'twilio-sip', config: sipConfig(endpointA) }) })`,
				`it('x', async () => {
	await assertProvider(
		{ name, type: 'twilio-sip', config: sipConfig(endpointA) }
	)
})`
			)
			assertLayout(
				`const rows = await queryTheDatabase(['alpha-one', 'bravo-two', 'charlie-three', 'delta-four'])`,
				`const rows = await queryTheDatabase(
	['alpha-one', 'bravo-two', 'charlie-three', 'delta-four']
)`
			)
		})

		it('keeps a single object argument hugged when it does not fit', () => {
			assertLayout(
				`await assertProvider({ name, type: 'twilio-sip', config: sipConfig(endpointA), extra: somethingElse.value })`,
				`await assertProvider({
	name,
	type: 'twilio-sip',
	config: sipConfig(endpointA),
	extra: somethingElse.value
})`
			)
		})

		it('puts a sole arrow argument on its own line when it fits there', () => {
			assertLayout(
				`const y = doSomething(item => doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta))`,
				`const y = doSomething(
	item => doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta)
)`
			)
			assertLayout(
				`await new Promise<void>((res, rej) => app.listen(0, err => (err ? rej(err) : res(1234567))))`,
				`await new Promise<void>(
	(res, rej) => app.listen(0, err => (err ? rej(err) : res(1234567)))
)`
			)
		})

		it('leaves a sole arrow argument that does not fit its own line', () => {
			assertLayout(
				`const y = doSomething(item => doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta, item.eps))`,
				`const y = doSomething(item =>
	doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta, item.eps)
)`
			)
		})

		it('hugs a last-argument function, breaking its parameters to fit', () => {
			assertLayout(
				`export function setupMockedTTS(t: TestContext, seconds = 1) {
	setupCartesiaTTSSEMock(t, async function*({ transcript }: { transcript: string }) {
		yield { type: 'done', status_code: 200 }
		yield { type: 'done', status_code: 201 }
	})
}`,
				`export function setupMockedTTS(t: TestContext, seconds = 1) {
	setupCartesiaTTSSEMock(t, async function*({
		transcript
	}: { transcript: string }) {
		yield { type: 'done', status_code: 200 }
		yield { type: 'done', status_code: 201 }
	})
}`
			)
			assertLayout(
				`function f() {
	describe('x', async function(first, second, third, fourthArgumentLong, fifthArgument) {
		work()
		more()
	})
}`,
				`function f() {
	describe('x', async function(
		first, second, third, fourthArgumentLong, fifthArgument
	) {
		work()
		more()
	})
}`
			)
		})

		it('hugs a function between single-line arguments', () => {
			assertLayout(
				`function f() {
	t.mock.method(Worker.prototype, 'postMessage', function(this: Worker, ...args: Parameters<Worker['postMessage']>) {
		worker = this
		return postMessage.apply(this, args)
	}, { times: 1 })
}`,
				`function f() {
	t.mock.method(Worker.prototype, 'postMessage', function(
		this: Worker, ...args: Parameters<Worker['postMessage']>
	) {
		worker = this
		return postMessage.apply(this, args)
	}, { times: 1 })
}`
			)
		})

		it('keeps a middle function when what follows it is too wide', () => {
			assertUnchanged(`function f() {
	t.mock.method(
		Worker.prototype,
		'postMessage',
		function(this: Worker, ...args: Parameters<Worker['postMessage']>) {
			work()
		},
		buildTheOptions(aVeryLongArgumentNameNumberOne, aVeryLongArgumentNameTwo, three)
	)
}`)
		})

		it('keeps two multi-line functions one argument per line', () => {
			assertUnchanged(`function f() {
	t.mock.method(
		Worker.prototype,
		function(this: Worker, ...args: Parameters<Worker['postMessage']>) {
			work()
		},
		function(this: Worker, ...args: Parameters<Worker['postMessage']>) {
			work()
		}
	)
}`)
		})

		it('keeps a last-argument function with unbreakable parameters', () => {
			assertUnchanged(`function f() {
	setupTheSomethingThatIsNamedVeryLongly(aVeryLongArgumentNameNumberOne, async() => {
		work()
	})
}`)
		})

		it('keeps a last-argument function after a multi-line argument', () => {
			assertUnchanged(`function f() {
	register(
		{
			first: 'aaaaaaaaaaaaaaaaaaaaaaaaaa',
			second: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
		},
		async function*({ transcript }: { transcript: string }) {
			work()
		}
	)
}`)
		})

		it('keeps a last-argument arrow with an expression body', () => {
			assertUnchanged(`function f() {
	register(
		aVeryLongArgumentNameNumberOne,
		({ transcript }: { transcript: string }) => makeTheThing(transcript, 1)
	)
}`)
		})

		it('keeps a last-argument function with a comment before it', () => {
			assertUnchanged(`function f() {
	setupCartesiaTTSSEMock(
		t,
		// the mock
		async function*({ transcript }: { transcript: string }) {
			work()
		}
	)
}`)
		})

		it("keeps dprint's layout when the hugged line is too wide", () => {
			assertLayout(
				`test('rejects HTTP failures without echoing response ' + 'bodies or query values', async(t) => { work(t) })`,
				`test(
	'rejects HTTP failures without echoing response ' + 'bodies or query values',
	async (t) => {
		work(t)
	}
)`
			)
		})

		it('hugs a first-argument function with a multi-line body', () => {
			assertLayout(
				`export default route(async({ params: { flowVersionId }, query: { wabaId }, pg }) => {
	const document = await load(flowVersionId, pg)
	return { document, wabaId }
}, { method: 'get', path: ['org', 'flows'], security: ORG_SECURITY_HANDLERS, rate: 100 })`,
				`export default route(async ({
	params: { flowVersionId }, query: { wabaId }, pg
}) => {
	const document = await load(flowVersionId, pg)
	return { document, wabaId }
}, {
	method: 'get',
	path: ['org', 'flows'],
	security: ORG_SECURITY_HANDLERS,
	rate: 100
})`
			)
			assertLayout(
				`export default route(async({ params: { flowVersionId }, query: { wabaId }, pg }) => {
	work()
}, { method: 'get' })`,
				`export default route(async ({
	params: { flowVersionId }, query: { wabaId }, pg
}) => {
	work()
}, { method: 'get' })`
			)
		})

		it('breaks several parameters of a hugged function onto one line', () => {
			assertLayout(
				`export default register(async(alphaParameterName, betaParameterName, gammaParameterName) => {
	work()
}, 'name')`,
				`export default register(async (
	alphaParameterName, betaParameterName, gammaParameterName
) => {
	work()
}, 'name')`
			)
		})

		it('does not hug when a later argument cannot follow the brace', () => {
			assertUnchanged(`export default register(
	async ({ params: { flowVersionId }, query: { wabaId }, pg }) => {
		work()
	},
	buildTheSecondArgument(
		firstOfThemWithAVeryLongName,
		secondOfThemWithAVeryLongNameToo,
		thirdOfThemWithAVeryLongNameThree
	)
)`)
		})

		it('does not hug when a later object stays multi-line', () => {
			assertUnchanged(`export default register(
	async ({ params: { flowVersionId }, query: { wabaId }, pg }) => {
		work()
	},
	{
		first: 'aaaaaaaaaaaaaaaaaaaaaaaaaa',
		second: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
	},
	'x'
)`)
		})

		it('does not hug when what follows overflows the closing line', () => {
			assertUnchanged(`export default register(
	async ({ params: { flowVersionId }, query: { wabaId }, pg }) => {
		work()
	},
	'some long string literal that is nearly the whole width of the line xxxxxxxxxx'
)`)
		})

		it('keeps a last-argument function with a block body hugged', () => {
			assertLayout(
				`describe('some long description of the thing under test here', async() => { await x() })`,
				`describe('some long description of the thing under test here', async () => {
	await x()
})`
			)
		})

		it('lays out nested calls inside a hugged argument', () => {
			assertLayout(
				`await outer({ inner: await helper({ alpha: 'aaaaaaaaaaaaaaaa', beta: 'bbbbbbbbbbbbbbbbbbbb' }, first), gamma: 'ccccccccccccccccc' }, second)`,
				`await outer({
	inner: await helper(
		{ alpha: 'aaaaaaaaaaaaaaaa', beta: 'bbbbbbbbbbbbbbbbbbbb' },
		first
	),
	gamma: 'ccccccccccccccccc'
}, second)`
			)
		})

		it('keeps nested lines of a hugged argument within the width', () => {
			assertLayout(
				`describe('x', () => { it('y', async() => { await assert.rejects(assertWorkspace({ customFields: [{ name: 'Customer score', validation: { type: 'number' } }], flows: [] }, ctx.pg), /error/) }) })`,
				`describe('x', () => {
	it('y', async () => {
		await assert.rejects(
			assertWorkspace({
				customFields: [
					{ name: 'Customer score', validation: { type: 'number' } }
				],
				flows: []
			}, ctx.pg),
			/error/
		)
	})
})`
			)
		})

		it('moves a comment inside an argument with it', () => {
			assertLayout(
				`await createField.run(first, { name: field.name, /* why */ validation: JSON.stringify(field.validation), extra: somethingElse.value }, pg)`,
				`await createField.run(
	first,
	{
		name: field.name,
		/* why */ validation: JSON.stringify(field.validation),
		extra: somethingElse.value
	},
	pg
)`
			)
		})

		it('keeps a comment inside a hugged argument', () => {
			assertLayout(
				`await createField.run({ name: field.name, /* why */ validation: JSON.stringify(field.validation), extra: somethingElse.value }, pg)`,
				`await createField.run({
	name: field.name,
	/* why */ validation: JSON.stringify(field.validation),
	extra: somethingElse.value
}, pg)`
			)
		})

		it('leaves a call with a comment between its arguments alone', () => {
			assertUnchanged(
				`await createField.run({ name: field.name, validation: JSON.stringify(field.validation), extra: somethingElse.value }, /* why */ pg)`
			)
		})

		it('leaves an argument with a multi-line template alone', () => {
			assertUnchanged(`await write({ alpha: 'aaaaaaaaaaaaaaaa', text: \`labels:
  - name: VIP
\`, gamma: 'ccccccccccc' }, pg)`)
		})
	})

	describe('templates', () => {
		it('keeps the text of a template, ${} contents included', () => {
			const source = `function page() {
	if(ready) {
		const script = \`import '\${pluginClientScriptUrl(PLUGIN_ID, 'workspace-config-editor')}'
globalThis.setup()\`
	}
}`
			// dprint re-wraps the ${}, which must be undone
			assert.notEqual(dprint(source), `${source}\n`)
			assertLayout(source, source)
		})

		it('keeps a template inside an argument that is laid out again', () => {
			assertLayout(
				`await query({ columns: \`\${columnsNeededForTheQuery.join(', ')},   \${other}\`, from: 'tableNameThatIsLong' }, [id])`,
				`await query({
	columns: \`\${columnsNeededForTheQuery.join(', ')},   \${other}\`,
	from: 'tableNameThatIsLong'
}, [id])`
			)
		})
	})

	describe('assignments', () => {
		it('breaks before = for a template that does not fit on the line', () => {
			assertLayout(
				`function f() {
	const url = \`https://huggingface.co/\${MODEL_REPO}/resolve/\${MODEL_REVISION}/\${name}\`
	this.cacheKey = \`\${this.baseUrl}:\${language}:\${voiceId}:\${seed}:\${temperature}:\${speed}\`
}`,
				`function f() {
	const url
		= \`https://huggingface.co/\${MODEL_REPO}/resolve/\${MODEL_REVISION}/\${name}\`
	this.cacheKey
		= \`\${this.baseUrl}:\${language}:\${voiceId}:\${seed}:\${temperature}:\${speed}\`
}`
			)
		})

		it('breaks before = for an arrow whose line is too wide', () => {
			assertLayout(
				`const DEFAULT_SILENCE_TRANSFORM: NonNullable<SilenceCheckerOpts['transform']> = () => ({ type: 'static', text: 'Are you still there?' })`,
				`const DEFAULT_SILENCE_TRANSFORM: NonNullable<SilenceCheckerOpts['transform']>
	= () => ({ type: 'static', text: 'Are you still there?' })`
			)
		})

		it('breaks before = when the initialiser fits flat below', () => {
			assertLayout(
				`const { rows: reasserted } = await ctx.pg.query('SELECT id FROM calls.phones where phone_number = 1')`,
				`const { rows: reasserted }
	= await ctx.pg.query('SELECT id FROM calls.phones where phone_number = 1')`
			)
		})

		it('breaks before the operator of a typed declaration or member', () => {
			assertLayout(
				`const typed: Array<Item> = await ctx.pg.query('SELECT id FROM calls.phones where x = 1')`,
				`const typed: Array<Item>
	= await ctx.pg.query('SELECT id FROM calls.phones where x = 1')`
			)
			assertLayout(
				`this.state.current.value ||= await loadTheCurrentStateFromTheDatabase(connection, other)`,
				`this.state.current.value
	||= await loadTheCurrentStateFromTheDatabase(connection, other)`
			)
		})

		it('breaks arguments when the initialiser does not fit below', () => {
			assertLayout(
				`const short = await ctx.pg.query('SELECT id FROM calls.phones WHERE id = 1 AND other = 2 AND more = 3 AND that = 4')`,
				`const short = await ctx.pg.query(
	'SELECT id FROM calls.phones WHERE id = 1 AND other = 2 AND more = 3 AND that = 4'
)`
			)
		})

		it('keeps = beside a hugged initialiser', () => {
			assertLayout(
				`const config = { alpha: 'aaaaaaaaaaaaaaaaaaaa', beta: 'bbbbbbbbbbbbbbbbbbbbbb', gamma: 'ccccccc' }`,
				`const config = {
	alpha: 'aaaaaaaaaaaaaaaaaaaa',
	beta: 'bbbbbbbbbbbbbbbbbbbbbb',
	gamma: 'ccccccc'
}`
			)
		})

		it('leaves a for header and a commented initialiser alone', () => {
			assertUnchanged(
				`for(let i = await computeTheStartingIndexForTheCurrentItemXXX(theCurrentItem, other); i < 3; i++) {}`
			)
			assertUnchanged(
				`const withComment = await ctx.pg.query(/* why */ 'SELECT id FROM calls.phones WHERE id = 1 AND other = 2 AND more')`
			)
		})
	})

	describe('classes', () => {
		it('breaks the type arguments of extends, not before it', () => {
			assertLayout(
				`export class SilenceChecker extends TransformStream<SilenceCheckerEvent, LLMStaticInput | InstructionTurn> {
	a = 1
}`,
				`export class SilenceChecker extends TransformStream<
	SilenceCheckerEvent,
	LLMStaticInput | InstructionTurn
> {
	a = 1
}`
			)
		})

		it('hugs implements the same way, and keeps a fitting clause below', () => {
			assertLayout(
				`class SilenceCheckerTransform implements Transformer<SilenceCheckerEvent, LLMStaticInput | InstructionTurn> {
	a = 1
}
export class LLMToolCallInvocation extends EventFrame<LLMToolCallInvocationData> {}`,
				`class SilenceCheckerTransform implements Transformer<
	SilenceCheckerEvent,
	LLMStaticInput | InstructionTurn
> {
	a = 1
}
export class LLMToolCallInvocation
	extends EventFrame<LLMToolCallInvocationData> {}`
			)
		})

		it('keeps the keyword on its own line when the clause fits there', () => {
			assertUnchanged(
				`export class WhatsAppBusinessAPI implements CommonPlatformAPI<WABAMetadataOrEmpty> {
	a = 1
}`
			)
		})

		it('keeps a class that fits on one line', () => {
			assertUnchanged(`class A extends Base<First, Second> {\n\ta = 1\n}`)
		})

		it('keeps dprint layout with both extends and implements', () => {
			assertUnchanged(
				`class SilenceCheckerTransform extends TransformStream<SilenceCheckerEvent, Second> implements Transformer<A, B> {
	a = 1
}`
			)
		})

		it('moves a multi-line type argument out a level', () => {
			assertLayout(
				`export class SilenceChecker extends TransformStream<{ eventNameThatIsLongXXXXXXXXXXX: string, other: number, third: boolean, fourth: Date }, LLMStaticInput> {
	a = 1
}`,
				`export class SilenceChecker extends TransformStream<
	{
		eventNameThatIsLongXXXXXXXXXXX: string
		other: number
		third: boolean
		fourth: Date
	},
	LLMStaticInput
> {
	a = 1
}`
			)
		})

		it('keeps dprint layout around a multi-line template argument', () => {
			assertUnchanged(
				`export class SilenceChecker extends TransformStream<{ eventNameThatIsLongXXXXXXXXXXX: \`first line
	second line\`, other: number, third: boolean, fourth: Date }, LLMStaticInput> {
	a = 1
}`
			)
		})

		it('keeps dprint layout when the heritage has no type arguments', () => {
			assertUnchanged(
				`export class AVeryLongClassNameThatFillsTheLineXXXXXXXXXXXXXXXXXXXXXX extends BaseClassName {
	a = 1
}`
			)
		})

		it('keeps dprint layout when the class line is already too wide', () => {
			assertUnchanged(
				`export class AVeryLongClassNameThatFillsTheLineXXXXXXXXXXXXXXXXXXXX extends Base<First, Second> {
	a = 1
}`
			)
		})

		it('counts the comma when checking a type argument fits', () => {
			assertUnchanged(
				`export class SilenceChecker extends TransformStream<${'A'.repeat(78)}, B> {
	a = 1
}`
			)
		})

		it('keeps dprint layout with a comment in the heritage', () => {
			assertUnchanged(
				`export class SilenceChecker /* why */ extends TransformStream<SilenceCheckerEvent, LLMStaticInput | InstructionTurn> {
	a = 1
}`
			)
		})
	})

	describe('chains', () => {
		it('puts the head alone on the first line and each link on its own', () => {
			assertLayout(
				`export const LabelSpec = z.strictObject({ name: LabelName, colourHex: ColorString.optional() }).name('LabelSpec')`,
				`export const LabelSpec = z
	.strictObject({ name: LabelName, colourHex: ColorString.optional() })
	.name('LabelSpec')`
			)
		})

		it('keeps a call as the head and lays out each link', () => {
			assertLayout(
				`const r = await fetch(url).then(res => res.json()).then(data => data.items.filter(Boolean)).catch(handle).finally(cleanupAfterTheFetchCompletes)`,
				`const r = await fetch(url)
	.then(res => res.json())
	.then(data => data.items.filter(Boolean))
	.catch(handle)
	.finally(cleanupAfterTheFetchCompletes)`
			)
		})

		it('treats a property read after a call as part of that link', () => {
			assertLayout(
				`const total = a?.b(xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx).c(yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy).d.e(zzzzzzzzzzzzzzzzzz)`,
				`const total = a
	?.b(xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx)
	.c(yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy).d
	.e(zzzzzzzzzzzzzzzzzz)`
			)
		})

		it('keeps a comment inside a link, leaves one between alone', () => {
			assertLayout(
				`export const Spec = z.strictObject({
	// why
	name: z.string().min(1).max(64),
	other: z.string().min(1).max(64).optional()
}).name('Spec')`,
				`export const Spec = z
	.strictObject({
		// why
		name: z.string().min(1).max(64),
		other: z.string().min(1).max(64).optional()
	})
	.name('Spec')`
			)
			assertUnchanged(
				`export const Spec = z.strictObject({ name: z.string().min(1).max(64), other: z.string().min(1).max(64).optional() }) // why
	.name('Spec')`
			)
		})

		it('folds a single link away from its head, not after =>', () => {
			assertLayout(
				`const stuff = (flows || []).map(flow => 'path' in flow ? loadFlowFromPath(flow.path) : flow)`,
				`const stuff = (flows || [])
	.map(flow => 'path' in flow ? loadFlowFromPath(flow.path) : flow)`
			)
		})

		it('folds a single link instead of breaking its arguments', () => {
			assertLayout(
				`describe('x', () => { async function consume() { for(let i = 0; i < 3; i++) { await scopedPg.query('call consume_waba_webhook_events($1);', [consumerId]) } } })`,
				`describe('x', () => {
	async function consume() {
		for(let i = 0; i < 3; i++) {
			await scopedPg
				.query('call consume_waba_webhook_events($1);', [consumerId])
		}
	}
})`
			)
			assertLayout(
				`assert.equal(reactionsResult.reactions.length, expectedCount, 'should be exactly 1')`,
				`assert
	.equal(reactionsResult.reactions.length, expectedCount, 'should be exactly 1')`
			)
		})

		it('keeps arguments broken when the folded link would not fit', () => {
			assertUnchanged(`await scopedPg.query(
	'call consume_waba_webhook_events_with_a_very_long_name($1, $2, $3, $4);',
	[consumerId, otherId]
)`)
		})

		it('keeps arguments broken when text after the call would overflow', () => {
			assertLayout(
				`const buttons = Array.from(checklist.querySelectorAll('.waba-checklist-controls button')) as unknown as SubmitButton[]`,
				`const buttons = Array.from(
	checklist.querySelectorAll('.waba-checklist-controls button')
) as unknown as SubmitButton[]`
			)
		})

		it('does not fold a call whose head spans lines', () => {
			assertUnchanged(`const x = [
	aaaaaaaaaaaaaaaaaaaa,
	bbbbbbbbbbbbbbbbbbbbbbbb,
	cccccccccccccccccccccccc
].includes(someValue)`)
		})

		it('puts the arrow on its own line when the link would not fold', () => {
			assertLayout(
				`const y = items.map(item => doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta))`,
				`const y = items.map(
	item => doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta)
)`
			)
		})

		it('does not fold a single link with a block body', () => {
			assertLayout(
				`const z = await Promise.all(items.map(async item => { await work(item) }))`,
				`const z = await Promise.all(items.map(async item => {
	await work(item)
}))`
			)
		})

		it('leaves no blank line before a first link that starts one', () => {
			assertLayout(
				`const dependenciesOf = (pkg: Package) => {
	return [dependencies, devDependencies, peerDependencies, optionalDependencies].flatMap(deps => Object.keys(deps || {})).filter(name => names.has(name))
}`,
				`const dependenciesOf = (pkg: Package) => {
	return [dependencies, devDependencies, peerDependencies, optionalDependencies]
		.flatMap(deps => Object.keys(deps || {}))
		.filter(name => names.has(name))
}`
			)
		})

		it('splits a chain whose template head is too wide once restored', () => {
			assertLayout(
				`function f() {
	return \`\${flowName}_\${actionLabel}_\${versionLabel}_\${new Date().toISOString()}\`.toLowerCase().replaceAll(/[^a-z0-9_]+/g, '_').slice(0, 512)
}`,
				`function f() {
	return \`\${flowName}_\${actionLabel}_\${versionLabel}_\${new Date().toISOString()}\`
		.toLowerCase()
		.replaceAll(/[^a-z0-9_]+/g, '_')
		.slice(0, 512)
}`
			)
		})

		it('leaves a short chain with a template on one line', () => {
			assertUnchanged(
				'const name = `${first} ${last}`.trim().toLowerCase().slice(0, 12)'
			)
		})

		it('keeps a chain when only a hugged function body runs over', () => {
			assertLayout(
				`async function f() {
	const task = Promise.all(Array.from({ length: writerCount }).map(async () => { const c = await pool.connect(); c.release() }))
}`,
				`async function f() {
	const task = Promise.all(
		Array.from({ length: writerCount }).map(async () => {
			const c = await pool.connect()
			c.release()
		})
	)
}`
			)
		})

		it('keeps a namespace head with its first link when all links fit', () => {
			assertLayout(
				`async function f() {
	await pool.query('x', [
		Array.from({ length: SUB_PER_TYPE_COUNT }).map((_, i) => ({ [k]: i.toString() })),
		messages.filter(m => m.role === 'toolResult' && m.content).map(m => contentText(m.content)).join('\\n')
	])
}`,
				`async function f() {
	await pool.query('x', [
		Array.from({ length: SUB_PER_TYPE_COUNT })
			.map((_, i) => ({ [k]: i.toString() })),
		messages
			.filter(m => m.role === 'toolResult' && m.content)
			.map(m => contentText(m.content))
			.join('\\n')
	])
}`
			)
		})

		it('folds only when the first line and the last link fit the width', () => {
			// the last link sits at three tabs (6 columns) and is followed by `,`
			const source = id => `function f() {
	return [Array.from(items).map(x => ${id}), 1]
}`
			const room = 80 - 6 - '.map(x => )'.length - 1
			const fits = run(source('a'.repeat(room)))
			assert(fits.includes(`Array.from(items)\n\t\t\t.map(`))
			const wide = run(source('a'.repeat(room + 1)))
			assert(!wide.includes(`Array.from(items)\n\t\t\t.map(`))
		})

		it('leaves a call head alone and splits a link that does not fit', () => {
			assertLayout(
				`function f() {
	return sharp(filePath).resize(THUMBNAIL_WIDTH).jpeg({ quality: 50 }).toBuffer().then(buffer => buffer)
}`,
				`function f() {
	return sharp(filePath)
		.resize(THUMBNAIL_WIDTH)
		.jpeg({ quality: 50 })
		.toBuffer()
		.then(buffer => buffer)
}`
			)
		})

		it('folds a single link that fits flat, though dprint hugged it', () => {
			assertLayout(
				`function f(content) {
	const buttons = content.buttons.map(b => ({ id: b.payload || b.label || '', title: b.label || '' }))
}`,
				`function f(content) {
	const buttons = content.buttons
		.map(b => ({ id: b.payload || b.label || '', title: b.label || '' }))
}`
			)
		})

		it('keeps a hugged last link when its arrow body fits flat', () => {
			assertLayout(
				`function f(variables) {
	return { parameters: Object.entries(variables).map(([key, value]) => ({ type: 'text', text: value, parameter_name: key })) }
}`,
				`function f(variables) {
	return {
		parameters: Object.entries(variables).map(([key, value]) => ({
			type: 'text',
			text: value,
			parameter_name: key
		}))
	}
}`
			)
		})

		it('splits a chain whose last argument is an object or array', () => {
			assertLayout(
				`function f() {
	return client.queue('events').send({ topic: 'test-topic-with-a-much-longer-name-than-before', payload: { data: 1 }, metadata: {} })
}`,
				`function f() {
	return client
		.queue('events')
		.send({
			topic: 'test-topic-with-a-much-longer-name-than-before',
			payload: { data: 1 },
			metadata: {}
		})
}`
			)
			assertLayout(
				`function f() {
	return Object.keys(source).concat(['first-entry-in-the-list-here', 'second-entry-in-the-list-here', 'third-entry-in-the-list-here'])
}`,
				`function f() {
	return Object
		.keys(source)
		.concat([
			'first-entry-in-the-list-here',
			'second-entry-in-the-list-here',
			'third-entry-in-the-list-here'
		])
}`
			)
		})

		it('joins a split chain when it stays hugged', () => {
			assertLaidOut(
				`async function f() {
	const task = Promise.all(
		Array
			.from({ length: writerCount })
			.map(async () => {
				const c = await pool.connect()
				c.release()
			})
	)
	const n = items
		.filter(i => i.ok)
		.map(i => {
			log(i)
			return i
		}).length
}`,
				`async function f() {
	const task = Promise.all(
		Array.from({ length: writerCount }).map(async () => {
			const c = await pool.connect()
			c.release()
		})
	)
	const n = items.filter(i => i.ok).map(i => {
		log(i)
		return i
	}).length
}`
			)
		})

		it('keeps a split chain split when the joined line would not fit', () => {
			const source = `class A {
	async f(rows) {
		for(const row of rows) {
			this.#activeRpcs[row.id] = catchAbortErrors(this.#respondToRpc(row))
				.finally(() => {
					delete this.#activeRpcs[row.id]
				})
		}
	}
}`
			assertLaidOut(source, source)
		})

		it('leaves a split chain with a multi-line template alone', () => {
			const source = `function f() {
	return items
		.filter(i => i.ok)
		.map(i => log(\`first
second\`, () => {
			log(i)
		}))
}`
			assertLaidOut(source, source)
		})

		it('keeps a split chain split when it would not stay hugged', () => {
			for(const source of [
				`function f() {
	return items
		.filter(item => {
			log(item)
			return item.enabled
		})
		.map(item => item.id)
}`,
				`function f() {
	return items
		.map(i => {
			log(i)
			return i
		})
		.toSorted()
}`,
				`function f() {
	const o = z
		.object({ a: 1 })
		.extend({
			bbbbbbbbbbbbbbbbbbbbbbbbbbbb: 2,
			cccccccccccccccccccccccccccc: 3,
			dddddddddddddddddd: 4
		}, () => {
			log()
		})
}`
			]) {
				assertLaidOut(source, source)
			}

			// joined, the opening line would be 81 columns
			const source = pad => `function f() {
	const x = ${'a'.repeat(pad)}
		.filter(i => i.ok)
		.map(i => {
			log(i)
			return i
		})
}`
			const fits = 80 - 2 - 'const x = .filter(i => i.ok).map(i => {'.length
			const fitting = `${source(fits)}\n`
			assert(!layoutOf(fitting, fitting).includes('\n\t\t.filter'))
			const wide = `${source(fits + 1)}\n`
			assert(layoutOf(wide, wide).includes('\n\t\t.filter'))
		})

		it('keeps a chain that ends in a property read', () => {
			assertLayout(
				`function f() {
	return items.filter(i => i.ok).map(async () => { log(i); return i }).length
}`,
				`function f() {
	return items.filter(i => i.ok).map(async () => {
		log(i)
		return i
	}).length
}`
			)
		})

		it('splits when a later argument or a bare link runs over', () => {
			assertLayout(
				`function f() {
	const x = foo.bar(1).baz({ aaaaaaaaaaaaaaaaaaaaaa: 1, bbbbbbbbbbbbbbbbbbbbbbbb: 2, cccccccccccccccc: 3 }, () => { x(); y() })
}`,
				`function f() {
	const x = foo
		.bar(1)
		.baz({
			aaaaaaaaaaaaaaaaaaaaaa: 1,
			bbbbbbbbbbbbbbbbbbbbbbbb: 2,
			cccccccccccccccc: 3
		}, () => {
			x()
			y()
		})
}`
			)
			assertLayout(
				`function f() {
	return items.map(i => { log(i); return i }).toSorted()
}`,
				`function f() {
	return items
		.map(i => {
			log(i)
			return i
		})
		.toSorted()
}`
			)
		})

		it('splits a chain whose restored template widens the opening line', () => {
			assertLayout(
				`function f() {
	return \`\${flowName}_\${actionLabel}_\${versionLabel}_\${new Date().toISOString()}\`.toLowerCase().replace(/x/g, m => { log(m); return m })
}`,
				`function f() {
	return \`\${flowName}_\${actionLabel}_\${versionLabel}_\${new Date().toISOString()}\`
		.toLowerCase()
		.replace(/x/g, m => {
			log(m)
			return m
		})
}`
			)
		})

		it('splits when an earlier link runs over or the line is wide', () => {
			assertLayout(
				`function f() {
	return items.filter(item => { log(item); return item.enabled }).map(item => { log(item); return item.id })
}`,
				`function f() {
	return items
		.filter(item => {
			log(item)
			return item.enabled
		})
		.map(item => {
			log(item)
			return item.id
		})
}`
			)
			// the opening line `const x = <head>.filter(i => i.ok).map(i => {`
			// is two tabs (4 columns) in
			const source = pad => `function f() {
	const x = ${'a'.repeat(pad)}.filter(i => i.ok).map(i => { log(i); return i })
}`
			const fits = 80 - 2 - 'const x = .filter(i => i.ok).map(i => {'.length
			assert(!run(source(fits)).includes('\n\t\t.filter'))
			assert(run(source(fits + 1)).includes('\n\t\t.filter'))
		})

		it('does not split a chain of one link', () => {
			assertLayout(
				`const name = this.options.logger.child({ module: 'assets', level: 'info', extra: somethingElse.value }).level`,
				`const name
	= this.options.logger.child(
		{ module: 'assets', level: 'info', extra: somethingElse.value }
	).level`
			)
		})

		it('does not touch a chain inside a template literal', () => {
			const source = `const t = \`\${a.b(
	x
).c(y)}\``
			assertLayout(source, source)
		})

		it('leaves a chain containing a multi-line template literal alone', () => {
			assertUnchanged(`const s = fooooooooooo.alpha(\`line one
line two\`).beta(1)`)
		})
	})

	describe('parameters', () => {
		it('puts parameters back on the line a function opens on', () => {
			assertLayout(
				`async function f() {
	const prompts = baseData.skills.map((skill): RegisterPromptArgs => [skill.name, { description: skill.description }, () => ({ description: skill.description, messages: [{ role: 'user', content: { type: 'text', text: skill.content } }] })])
}`,
				`async function f() {
	const prompts = baseData.skills.map((skill): RegisterPromptArgs => [
		skill.name,
		{ description: skill.description },
		() => ({
			description: skill.description,
			messages: [
				{ role: 'user', content: { type: 'text', text: skill.content } }
			]
		})
	])
}`
			)
		})

		it('does the same for several parameters', () => {
			assertLayout(
				`function f() {
	const pairs = Array.from({ length: Number(queues) }).flatMap((_, i) => [\`test_queue_\${i}\`, \`test_queue_\${i}_retry\`, \`test_queue_\${i}_failed\`, 'x'])
}`,
				`function f() {
	const pairs = Array.from({ length: Number(queues) }).flatMap((_, i) => [
		\`test_queue_\${i}\`,
		\`test_queue_\${i}_retry\`,
		\`test_queue_\${i}_failed\`,
		'x'
	])
}`
			)
		})

		it('joins only when the opening line fits within 80 columns', () => {
			const source = id => `function f() {
	const x = items.map((${id}): Result => [firstItemValue, secondItemValue, thirdItemValue, fourthItemValue, fifth])
}`
			const opening = id => `\tconst x = items.map((${id}): Result => [`
			// a tab is two columns
			const fits = 80 - (opening('').length + 1)
			assert(
				run(source('a'.repeat(fits))).includes(`${'a'.repeat(fits)}): Result`)
			)
			assert(
				!run(source('a'.repeat(fits + 1)))
					.includes(`(${'a'.repeat(fits + 1)}): Result`)
			)
		})

		it('keeps parameters apart when the opening line is too wide', () => {
			assertLayout(
				`function f() {
	const prompts = baseData.skills.map((skillWithAVeryLongNameIndeedYesIndeed, indexOfIt): RegisterPromptArgs => [skillWithAVeryLongNameIndeedYesIndeed.name, { description: 1 }, () => ({ description: 2, messages: [{ role: 'user', content: { type: 'text', text: 1 } }] })])
}`,
				`function f() {
	const prompts = baseData.skills.map((
		skillWithAVeryLongNameIndeedYesIndeed, indexOfIt
	): RegisterPromptArgs => [
		skillWithAVeryLongNameIndeedYesIndeed.name,
		{ description: 1 },
		() => ({
			description: 2,
			messages: [{ role: 'user', content: { type: 'text', text: 1 } }]
		})
	])
}`
			)
		})

		it('keeps parameters apart before a multi-line return type', () => {
			assertUnchanged(`function f() {
	const withoutResponse = (stream: StreamFunction<string, any>): StreamFunction<string, any> => ((model, context, options) => stream(model, context, { ...options, onResponse: undefined }))
}`)
		})

		it('keeps parameters apart when one of them is multi-line', () => {
			assertUnchanged(`function f() {
	const x = items.map((a, { alpha, beta, gamma, delta, epsilon, zeta, eta, theta, iota, kappa, lambda }) => [first, second])
}`)
		})

		it('keeps parameters apart around a comment', () => {
			assertUnchanged(`function f() {
	const x = items.map((
		// the item
		item
	): Result => [first, second, third, fourth, fifth, sixth, seventh, eighth])
}`)
		})

		it('hugs a sole destructured parameter', () => {
			assertLayout(
				`export function createAssetHttpHandler({ assetsPath = ASSETS_PATH, db, logger: defaultLogger }: ServeAssetsOptions) { return 1 }`,
				`export function createAssetHttpHandler({
	assetsPath = ASSETS_PATH, db, logger: defaultLogger
}: ServeAssetsOptions) {
	return 1
}`
			)
		})

		it('hugs an arrow parameter, an array pattern and a default', () => {
			assertLayout(
				`export const handler = async({ assetsPath = ASSETS_PATH, db, logger: defaultLogger }: ServeAssetsOptions = {}) => { return 1 }`,
				`export const handler = async ({
	assetsPath = ASSETS_PATH, db, logger: defaultLogger
}: ServeAssetsOptions = {}) => {
	return 1
}`
			)
			assertLayout(
				`const f = ([firstItemInTheList, secondItemInTheList, thirdItemInTheList, fourth]: Items) => 1`,
				`const f = ([
	firstItemInTheList, secondItemInTheList, thirdItemInTheList, fourth
]: Items) => 1`
			)
		})

		it('keeps one property per line when they do not fit on one', () => {
			assertLayout(
				`export function f({ aaaaaaaaaaaaaaaaaaaaaaaaaa, bbbbbbbbbbbbbbbbbbbbbbbbbb, cccccccccccccccccccccc }: AssertFlowWithPluginsOptions) { return 1 }`,
				`export function f({
	aaaaaaaaaaaaaaaaaaaaaaaaaa, bbbbbbbbbbbbbbbbbbbbbbbbbb, cccccccccccccccccccccc
}: AssertFlowWithPluginsOptions) {
	return 1
}`
			)
			assertLayout(
				`export function f({ aaaaaaaaaaaaaaaaaaaaaaaaaa, bbbbbbbbbbbbbbbbbbbbbbbbbb, ccccccccccccccccccccccc }: AssertFlowWithPluginsOptions) { return 1 }`,
				`export function f({
	aaaaaaaaaaaaaaaaaaaaaaaaaa,
	bbbbbbbbbbbbbbbbbbbbbbbbbb,
	ccccccccccccccccccccccc
}: AssertFlowWithPluginsOptions) {
	return 1
}`
			)
			assertLayout(
				`async function f({ flow, orgId, currentFlow, resolutions, pg, nested: { a, b } = { a: 1, b: 2, cccccccccccc: 3 } }: Options): Promise<Result> { return 1 }`,
				`async function f({
	flow,
	orgId,
	currentFlow,
	resolutions,
	pg,
	nested: { a, b } = { a: 1, b: 2, cccccccccccc: 3 }
}: Options): Promise<Result> {
	return 1
}`
			)
		})

		it('pulls the type up beside the closing brace', () => {
			assertLayout(
				`class A { method({ alphaaaaaaaaaaaaaaaaaaa, betaaaaaaaaaaaaaaaaaaaaa, gammaaaaaaaaaaaaa }: Optionsssssss): Promise<void> { return } }`,
				`class A {
	method({
		alphaaaaaaaaaaaaaaaaaaa, betaaaaaaaaaaaaaaaaaaaaa, gammaaaaaaaaaaaaa
	}: Optionsssssss): Promise<void> {
		return
	}
}`
			)
		})

		it('puts parameters on one line between the parentheses', () => {
			assertLayout(
				`function sipConfig(endpointId: string, auth?: { username: string, password: string }) { return 1 }`,
				`function sipConfig(
	endpointId: string, auth?: { username: string, password: string }
) {
	return 1
}`
			)
			assertLayout(
				`class A { method(firstParameterName: string, secondParameterName: number, third: boolean): void {} }`,
				`class A {
	method(
		firstParameterName: string, secondParameterName: number, third: boolean
	): void {}
}`
			)
		})

		it('keeps parameters one per line when they do not fit on one line', () => {
			assertLayout(
				`function tooLong(someVeryLongParameterName: string, anotherVeryLongParameterName: number, yetAnotherParameter: boolean) { return 1 }`,
				`function tooLong(
	someVeryLongParameterName: string,
	anotherVeryLongParameterName: number,
	yetAnotherParameter: boolean
) {
	return 1
}`
			)
		})

		it('leaves parameters with a comment between them alone', () => {
			assertUnchanged(
				`function withComment(endpointIdentifier: string, /* why */ auth: { username: string, password: string }) { return 1 }`
			)
		})

		it('keeps several parameters one per line', () => {
			assertLayout(
				`export function render({ a, b }: Props, extra: Extra, more: MoreOptionsForThisFunction, last: LastParameterType) { return 1 }`,
				`export function render(
	{ a, b }: Props,
	extra: Extra,
	more: MoreOptionsForThisFunction,
	last: LastParameterType
) {
	return 1
}`
			)
		})
	})

	describe('arrays', () => {
		it('puts a sole object entry on its own line', () => {
			assertLayout(
				`const a = { customFields: [{ name: 'Customer score', validation: { type: 'number' }, other: 'something' }], flows: [] }`,
				`const a = {
	customFields: [
		{
			name: 'Customer score',
			validation: { type: 'number' },
			other: 'something'
		}
	],
	flows: []
}`
			)
		})

		it('puts a sole array or function entry on its own line', () => {
			assertLayout(
				`const f = { items: [() => { work() }], flows: [] }`,
				`const f = {
	items: [
		() => {
			work()
		}
	],
	flows: []
}`
			)
		})

		it('leaves an array with a comment before its entry alone', () => {
			assertUnchanged(
				`const a = { items: [/* why */ { name: 'Customer score', validation: { type: 'number' }, other: 'something' }], flows: [] }`
			)
		})
	})

	describe('arrow bodies', () => {
		it('keeps a ternary body beside the arrow', () => {
			assertLayout(
				`schema.refine(spec => isBuiltinProvider(spec.id) ? spec.metadata === undefined : spec.metadata !== undefined, 'Custom providers need metadata, built-in providers must not set it')`,
				`schema.refine(
	spec => isBuiltinProvider(spec.id)
		? spec.metadata === undefined
		: spec.metadata !== undefined,
	'Custom providers need metadata, built-in providers must not set it'
)`
			)
		})

		it('hugs a call body and closes the outer call after it', () => {
			assertLayout(
				`const a = await withStartFlag(() => assertWorkspace({ customFields: [], flows: [doc], startFlows: [{ name: doc.name }], extra: somethingElse.value }))`,
				`const a = await withStartFlag(() => assertWorkspace({
	customFields: [],
	flows: [doc],
	startFlows: [{ name: doc.name }],
	extra: somethingElse.value
}))`
			)
		})

		it('applies both rules when they meet', () => {
			assertLayout(
				`const b = await withStartFlag(() => assertWorkspace({ customFields: [], flows: [doc], startFlows: [{ name: doc.name }] }, ctx.pg))`,
				`const b = await withStartFlag(() => assertWorkspace(
	{ customFields: [], flows: [doc], startFlows: [{ name: doc.name }] },
	ctx.pg
))`
			)
		})

		it('keeps the body on the next line when the arrow is too wide', () => {
			assertLayout(
				`const y = items.map(item => doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta, item.eps))`,
				`const y = items.map(item =>
	doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta, item.eps)
)`
			)
		})

		it('breaks the parameters instead of indenting a multi-line body', () => {
			assertLayout(
				`export const describe = (desc: string, fn: (ctx: TestContext) => void) => _describe(desc, () => {
	const orgId = 1
})`,
				`export const describe = (
	desc: string, fn: (ctx: TestContext) => void
) => _describe(desc, () => {
	const orgId = 1
})`
			)
			assertLayout(
				`foo(first, (oneParameter: string, twoParameter: SomeVeryLongTypeName) => doSomething(one, () => {
	work()
}))`,
				`foo(
	first,
	(
		oneParameter: string, twoParameter: SomeVeryLongTypeName
	) => doSomething(one, () => {
		work()
	})
)`
			)
		})

		it('indents the body when the arrow line would still not fit', () => {
			assertUnchanged(
				`export const describe = (desc: string, fn: (ctx: TestContext) => void) =>
	_describeSomethingWithAnExtremelyLongNameThatCannotPossiblyFitBesideTheArrowAtAll(() => {
		work()
	})`
			)
		})

		it('indents a single-line body instead of breaking the parameters', () => {
			assertUnchanged(`const y = items.map((item) =>
	doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta, item.eps)
)`)
		})

		it('indents the body when there are no parameters to break', () => {
			assertUnchanged(`export const makeSomething = () =>
	doSomethingVeryLongNamed(argumentOne, argumentTwo, () => {
		work()
	})`)
			assertUnchanged(`export const withSomething = item =>
	doSomethingVeryLong(item.alpha, item.beta, () => {
		work()
	})`)
			assertUnchanged(
				`export const makeSomething = ({ alpha, beta }: Options) =>
	doSomethingVeryLong(alpha, beta, () => {
		work()
	})`
			)
		})

		it('leaves a body containing a multi-line template literal alone', () => {
			assertUnchanged(`const query = (table: string) =>
	run(\`select *
from \${table}\`)`)
		})
	})

	describe('casts', () => {
		it('puts an object type on its own line when it fits there', () => {
			assertLayout(
				`async function f() {
	const health = await response.json().catch(() => null) as { ready?: boolean, loading?: boolean, failed?: unknown } | null
}`,
				`async function f() {
	const health = await response.json().catch(() => null) as
		{ ready?: boolean, loading?: boolean, failed?: unknown } | null
}`
			)
		})

		it('does the same after as unknown as', () => {
			assertLayout(
				`async function f() {
	const body = await submit.json() as unknown as { submitted: { templateId: string, actionLabel: string, name: string }[] }
}`,
				`async function f() {
	const body = await submit.json() as unknown as
		{ submitted: { templateId: string, actionLabel: string, name: string }[] }
}`
			)
		})

		it('keeps the hug when the type does not fit flat on its own line', () => {
			assertUnchanged(`async function f() {
	const big = await response.json() as {
		aVeryLongPropertyNameNumberOne: string
		aVeryLongPropertyNameNumberTwo: number
		three: boolean
	}
}`)
		})

		it('breaks only when the flat type fits within 80 columns', () => {
			const type = width => `{ a: '${'x'.repeat(width)}', b: 1 }`
			const source = width => `async function f() {
	const value = await load() as ${type(width)} | null
}`
			// the continuation line is two tabs (4 columns) plus the type
			const fits = 80 - 4 - `{ a: '', b: 1 } | null`.length
			assert(run(source(fits)).includes('as\n'))
			assert(!run(source(fits + 1)).includes('as\n'))
		})

		it('keeps the hug when a line comment keeps the type multi-line', () => {
			assertUnchanged(`async function f() {
	const health = await response.json().catch(() => null) as {
		ready?: boolean // line
		loading?: boolean
	} | null
}`)
		})

		it('carries a block comment in the type along', () => {
			assertLayout(
				`async function f() {
	const health = await response.json().catch(() => null) as { /* ready once loaded */ ready?: boolean, loading?: boolean } | null
}`,
				`async function f() {
	const health = await response.json().catch(() => null) as
		{ /* ready once loaded */ ready?: boolean, loading?: boolean } | null
}`
			)
		})

		it('keeps a type that does not start with an object type', () => {
			assertUnchanged(`async function f() {
	const health = await response.json().catch(() => null) as Array<
		{ ready?: boolean, loading?: boolean, failed?: unknown }
	>
}`)
		})
	})

	describe('ternaries', () => {
		it('indents a nested conditional one level per nesting', () => {
			assertLayout(
				`function turnEvent(state: TurnState, quietMs = 0) {
	return new TurnDetectorEventFrame({
		data: state === 'start' ? { state, turnIdx: 0, speechMs: 200 } : state === 'eager-end' ? { state, quietMs } : { state, confidence: 0.9, quietMs }
	})
}`,
				`function turnEvent(state: TurnState, quietMs = 0) {
	return new TurnDetectorEventFrame({
		data: state === 'start'
			? { state, turnIdx: 0, speechMs: 200 }
			: state === 'eager-end'
				? { state, quietMs }
				: { state, confidence: 0.9, quietMs }
	})
}`
			)
		})

		it('indents a conditional in the consequent too', () => {
			assertLayout(
				`const x = cond1XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX ? cond2XXXXXXXXXXXXXXXXXXXXXXXXXX ? innerAXXXXXXXXXXXXXXXXXXXX : innerBXXXXXXXXXXXXXXXXXX : outerElseXXXXXXXXXXXXXXXXXXXXX`,
				`const x = cond1XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
	? cond2XXXXXXXXXXXXXXXXXXXXXXXXXX
		? innerAXXXXXXXXXXXXXXXXXXXX
		: innerBXXXXXXXXXXXXXXXXXX
	: outerElseXXXXXXXXXXXXXXXXXXXXX`
			)
		})

		it('lays a conditional type out like a conditional expression', () => {
			assertLayout(
				`type InnerClientOf<T> = T extends ScopedPgClient<infer U> ? U : T extends ScopedPgPool<infer U> ? U : T extends PgClientLike ? T : never
type DistributivePick<T, K extends keyof T> = T extends unknown ? Pick<T, K> : never
type Short<T> = T extends string ? 1 : 2`,
				`type InnerClientOf<T> = T extends ScopedPgClient<infer U>
	? U
	: T extends ScopedPgPool<infer U>
		? U
		: T extends PgClientLike
			? T
			: never
type DistributivePick<T, K extends keyof T> = T extends unknown
	? Pick<T, K>
	: never
type Short<T> = T extends string ? 1 : 2`
			)
		})

		it('lays a conditional type in a mapped property out the same way', () => {
			assertLayout(
				`type Map = {
	[K2 in PlatformConnectionRPCs['kind']]: Extract<PlatformConnectionRPCs, { kind: K2 }> extends { fnName: K } ? K2 : never
}`,
				`type Map = {
	[K2 in PlatformConnectionRPCs['kind']]:
		Extract<PlatformConnectionRPCs, { kind: K2 }> extends { fnName: K }
			? K2
			: never
}`
			)
		})
	})

	describe('unions', () => {
		it('puts one object member on each line', () => {
			assertLayout(
				`type AppStateSyncResult = { type: 'success', version: number } | { type: 'need-keys', missingKeyIds: string[] } | { type: 'error', error: Error }`,
				`type AppStateSyncResult = { type: 'success', version: number }
	| { type: 'need-keys', missingKeyIds: string[] }
	| { type: 'error', error: Error }`
			)
		})

		it('starts on the next line when the first member does not fit', () => {
			assertLayout(
				`type R = { type: 'success', version: number, payload: SomeVeryLongTypeName<WithArgs> } | { type: 'error', error: Error }`,
				`type R =
	| {
		type: 'success'
		version: number
		payload: SomeVeryLongTypeName<WithArgs>
	}
	| { type: 'error', error: Error }`
			)
		})

		it('keeps the first member on the line while it fits in 80 columns', () => {
			assertLayout(
				`type A = { a: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' } | { b: 1 } | { c: 2, d: 3 }`,
				`type A = { a: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' }
	| { b: 1 }
	| { c: 2, d: 3 }`
			)
			assertLayout(
				`type A = { a: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' } | { b: 1 } | { c: 2, d: 3 }`,
				`type A =
	| { a: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' }
	| { b: 1 }
	| { c: 2, d: 3 }`
			)
		})

		it('lays out a union in a property, a parameter and a nested union', () => {
			assertLayout(
				`type R = { type: 'success', inner: { kind: 'a', value: number } | { kind: 'b', values: string[], more: number[] } | { kind: 'c' }, x: string } | { type: 'error', error: Error }`,
				`type R =
	| {
		type: 'success'
		inner: { kind: 'a', value: number }
			| { kind: 'b', values: string[], more: number[] }
			| { kind: 'c' }
		x: string
	}
	| { type: 'error', error: Error }`
			)
			assertLayout(
				`function f(x: { type: 'success', version: number } | { type: 'need-keys', missingKeyIds: string[] } | { type: 'error', error: Error }) { return x }`,
				`function f(
	x: { type: 'success', version: number }
		| { type: 'need-keys', missingKeyIds: string[] }
		| { type: 'error', error: Error }
) {
	return x
}`
			)
		})

		it('leaves a union that fits, a literal union and a return type', () => {
			assertUnchanged(`type S = { a: 1 } | { b: 2 }`)
			assertUnchanged(
				`type K = 'aaaaaaaaaaaaaaaaaaaa' | 'bbbbbbbbbbbbbbbbbbbbbbbb' | 'cccccccccccccccccccccc' | 'dddddddddddddddddd'`
			)
			assertUnchanged(
				`async function f(): Promise<void> | { type: 'need-keys', missingKeyIds: string[], more: string[] } | { type: 'error', error: Error } { return 1 }`
			)
		})

		it('leaves a union with a comment as dprint printed it', () => {
			assertUnchanged(
				`type R = { type: 'success', version: number } | /* why */ { type: 'need-keys', missingKeyIds: string[] } | { type: 'error', error: Error }`
			)
		})
	})

	describe('imports', () => {
		it('breaks a lone specifier that does not fit', () => {
			assertLayout(
				`import { assertAgentProviders as assertAgentProvidersQuery } from '@messcat/agent/queries'
export { assertAgentProviders as assertAgentProvidersQuery2 } from '@messcat/agent/queries'`,
				`import {
	assertAgentProviders as assertAgentProvidersQuery
} from '@messcat/agent/queries'
export {
	assertAgentProviders as assertAgentProvidersQuery2
} from '@messcat/agent/queries'`
			)
		})

		it('keeps imports that fit, or that have no braces to break', () => {
			assertUnchanged(`import { a } from './short.ts'
import defaultExport from '../../a/very/long/module/path/that/cannot/be/split/anywhere.ts'
import * as everything from '../../a/very/long/module/path/that/cannot/be/split/anywhere.ts'`)
		})
	})

	describe('comments', () => {
		it('carries the overflow into the next line of the paragraph', () => {
			assertLayout(
				`function f() {
	// we wait a bit before adding the event listener and modifying the
	// hx-trigger, because the error message element (with the retry button) needs to be
	// inserted into the DOM first, before HTMX can find the retry button and attach the
	// event listener to it.
	// we add a trigger to the original request element
	return 1
}`,
				`function f() {
	// we wait a bit before adding the event listener and modifying the
	// hx-trigger, because the error message element (with the retry button) needs
	// to be inserted into the DOM first, before HTMX can find the retry button
	// and attach the event listener to it.
	// we add a trigger to the original request element
	return 1
}`
			)
		})

		it('puts the overflow on its own line when the next cannot take it', () => {
			assertLayout(
				`function f() {
	// this comment line is long enough that it does not fit within the eighty columns
	//
	// next paragraph
	return 1
}`,
				`function f() {
	// this comment line is long enough that it does not fit within the eighty
	// columns
	//
	// next paragraph
	return 1
}`
			)
			assertLayout(
				`function f() {
	// this comment line is long enough that it does not fit within the eighty columns
	// - an item
	return 1
}`,
				`function f() {
	// this comment line is long enough that it does not fit within the eighty
	// columns
	// - an item
	return 1
}`
			)
		})

		it('wraps a list item under its marker without merging', () => {
			assertLayout(
				`function f() {
	// - an item of a list that is long enough that it does not fit in eighty columns at all
	// - next item
	return 1
}`,
				`function f() {
	// - an item of a list that is long enough that it does not fit in eighty
	//   columns at all
	// - next item
	return 1
}`
			)
		})

		it('counts a tab as two columns', () => {
			assertLayout(
				`function g() {
	if(a) {
		if(b) {
			// a comment three tabs deep that counts as six columns, so it wraps early on
			return 1
		}
	}
}`,
				`function g() {
	if(a) {
		if(b) {
			// a comment three tabs deep that counts as six columns, so it wraps early
			// on
			return 1
		}
	}
}`
			)
		})

		it('does not merge a list item into the line after it', () => {
			assertLayout(
				`function f() {
	// - an item of a list that is long enough that it does not fit in eighty columns at all
	// a plain line after the item
	return 1
}`,
				`function f() {
	// - an item of a list that is long enough that it does not fit in eighty
	//   columns at all
	// a plain line after the item
	return 1
}`
			)
		})

		it('moves a trailing comment above its line', () => {
			assertLayout(
				`const x = a // a trailing comment that is long enough to push the whole line past eighty`,
				`// a trailing comment that is long enough to push the whole line past eighty
const x = a`
			)
		})

		it('keeps a trailing comment when the code does not fit anyway', () => {
			assertUnchanged(
				`import something from '../../a/very/long/module/path/that/cannot/be/split/anywhere.ts' // why`
			)
		})

		it('leaves directives, fences, indented lines and wide words alone', () => {
			assertUnchanged(
				`// eslint-disable-next-line some-rule-with-a-very-long-name -- and a very long reason text here
// \`\`\`
// const veryLongCodeInsideAFence = someFunction(argumentNumberOne, argumentNumberTwo, three)
// \`\`\`
//   an indented continuation that is long enough that it does not fit in eighty columns
/// <reference types="a-very-long-package-name-that-passes-the-eighty-columns-limit-by-itself" />
// https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
const y = 1`.replaceAll('\\`', '`')
			)
		})

		it('does not wrap slashes inside a string or a template', () => {
			assertLayout(
				`const s = 'a string // with slashes that is long enough to pass the eighty columns limit'
const t = \`a template // with slashes that is long enough to pass the eighty columns limit\``
					.replaceAll('\\`', '`'),
				`const s
	= 'a string // with slashes that is long enough to pass the eighty columns limit'
const t
	= \`a template // with slashes that is long enough to pass the eighty columns limit\``
					.replaceAll('\\`', '`')
			)
		})

		it('expands a long one-line JSDoc block and wraps its lines', () => {
			assertLayout(
				`/** A very long single line JSDoc comment that certainly goes past the eighty column limit */
function a() {}`,
				`/**
 * A very long single line JSDoc comment that certainly goes past the eighty
 * column limit
 */
function a() {}`
			)
		})

		it('leaves a multi-line block without a gutter alone', () => {
			assertUnchanged(`/*
a plain block comment line without a gutter that is long enough to pass the eighty columns
*/
const a = 1`)
		})

		it('leaves a block directive and a block followed by code alone', () => {
			assertUnchanged(
				`/* eslint-disable some-rule-with-a-very-long-name, another-rule-with-a-long-name, third */
/** a long one-line block comment that passes the eighty columns limit */ function a() {}`
			)
		})

		it('keeps a one-line block that cannot be split', () => {
			assertUnchanged(
				`/** https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa */
function a() {}`
			)
		})

		it('wraps JSDoc lines, keeping fences, tags and the closer', () => {
			assertLayout(
				`/**
 * A very long paragraph in a JSDoc comment that certainly goes past the eighty column limit.
 * continues here
 *
 * - a list item that is very long and certainly goes past the eighty column limit by a lot
 * - second
 *
 * \`\`\`ts
 * const x = aVeryLongCodeLineThatMustNotBeWrapped(withSomeArguments, andSomeMoreArguments1)
 * \`\`\`
 * @param name the name of the thing that is rather long and goes past the eighty column limit
 */
function b() {}`.replaceAll('\\`', '`'),
				`/**
 * A very long paragraph in a JSDoc comment that certainly goes past the eighty
 * column limit. continues here
 *
 * - a list item that is very long and certainly goes past the eighty column
 *   limit by a lot
 * - second
 *
 * \`\`\`ts
 * const x = aVeryLongCodeLineThatMustNotBeWrapped(withSomeArguments, andSomeMoreArguments1)
 * \`\`\`
 * @param name the name of the thing that is rather long and goes past the
 * eighty column limit
 */
function b() {}`.replaceAll('\\`', '`')
			)
		})

		it('moves a trailing comment inside a call above its argument', () => {
			assertLayout(
				`const result = await assertSomething({ alpha: 1 }, // a long trailing comment pushing this line far past eighty columns
	third)`,
				`const result = await assertSomething(
	// a long trailing comment pushing this line far past eighty columns
	{ alpha: 1 },
	third
)`
			)
		})

		it('refits a comment that moves a level deeper', () => {
			assertLayout(
				`await createField.run(first, {
	// word word word word word word word word word word word word word word 12345
	name: field.name,
	validation: JSON.stringify(field.validation),
	extra: somethingElse.value
}, pg)`,
				`await createField.run(
	first,
	{
		// word word word word word word word word word word word word word word
		// 12345
		name: field.name,
		validation: JSON.stringify(field.validation),
		extra: somethingElse.value
	},
	pg
)`
			)
		})
	})
})

// the layout is a fixpoint: formatting its own output changes nothing
function assertLayout(input, expected) {
	const output = run(input)
	assert.equal(output, `${expected}\n`)
	assert.equal(run(output), output)
}

function assertUnchanged(input) {
	const dprintOutput = dprint(input)
	assert.equal(run(input), dprintOutput)
	assert.equal(run(dprintOutput), dprintOutput)
}

// formatted text goes in as it is: dprint keeps a chain split one link per line
// and does not join it
function assertLaidOut(formatted, expected) {
	const input = `${formatted}\n`
	const output = layoutOf(input, input)
	assert.equal(output, `${expected}\n`)
	assert.equal(layoutOf(output, output), output)
}

function run(input) {
	return layoutOf(input, dprint(input))
}

function layoutOf(input, text) {
	return layout(text, {
		filename,
		source: input,
		lineWidth: dprintConfig.lineWidth,
		indentWidth: dprintConfig.indentWidth,
		formatSnippet: (snippet, lineWidth) =>
			dprint(snippet, { ...dprintConfig, lineWidth })
	})
}

function dprint(input, overrideConfig = dprintConfig) {
	return format('', overrideConfig, {}, filename, input, 'typescript')
}
