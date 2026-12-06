# Line-break spec

How every line of TS/TSX/JS must be formatted. The formatter decides layout; the
source's previous layout is never consulted.

Status tags:
- `[dprint]` produced by dprint with the current config
- `[built]` produced by `plugins/dprint-extended.mjs` today

## 0. Definitions

- **Width**: 80 columns. A tab counts as 2 columns. Measured on the whole line,
  including trailing `,`, `)`, `{`.
- **Fits**: every line of the candidate layout is <= 80 columns.
- **Flat**: a node printed on a single line (dprint at a very large width).
- **Ladder**: for each construct, try the layouts below in order and take the
  first one that fits. If none fits, take the last one and apply the ladder
  again to each child, laid out at its own new indent.
- **Never broken** (may exceed 80): string literals, regex literals, comments,
  import specifier names, URLs.
- **Template literals are never reformatted**: the text, including `${}`
  contents, is kept exactly as written; only the position and indent of the
  template's first line follow the layout.
- **Untouched by the post-processor**: a range containing a multi-line
  template/string literal, or a comment *between* the parts being moved
  (arguments, chain links, array entries, the text before an arrow body), stays
  as dprint printed it. A comment inside an argument or link moves with it.
  Nothing inside a template literal is ever rewritten.
- Style: tabs, no semicolons, single quotes, no trailing commas.
- Spacing house style: `if(`, `for(`, `while(`, `switch(`, `catch(`, `async(`,
  `function(`, `catch{}`.

## 1. Any line

1. If the whole construct fits in 80 columns, print it on one line.
   `const a = foo(b, { c: 1 })`   `[dprint]`
2. Otherwise apply the rule for its construct below.

Never one line even when short: functions and arrows with a block body,
`if`/`for`/`while`/`try` blocks, classes, multi-line templates.

## 2. Declarations and assignments: `lhs = init`

Applies to a single-declarator `const`/`let`/`var` (not a `for` initialiser) and
to every assignment statement: `x = ...`, `x.y = ...`, `x.y.z ||= ...`, etc.

1. Fits on one line: `lhs = init`.   `[dprint]`
2. `init` is an object, array, function, class, template or JSX: keep the
   operator on the `lhs` line and break `init` by its own rule (sections 4, 5, 13).   `[dprint]`
   When dprint instead ended the line with the operator (an arrow or template
   that does not fit beside it), the operator moves to the start of the next
   line like step 3 and the initialiser keeps dprint's layout.   `[built]`
3. Otherwise break before the operator when `init`, printed flat, fits on the
   next line (indented one level, operator first):   `[built]`
   ```
   const { rows: reasserted }
   	= await ctx.pg.query('SELECT id FROM calls.phones')

   this.state.current
   	= await loadTheCurrentStateFromTheDatabase(connection)
   ```
4. Otherwise keep `lhs = init` and break `init` by its own rule (usually its
   call arguments, section 3, or its chain, section 8).   `[dprint]`
   ```
   const short = await ctx.pg.query(
   	'SELECT id FROM calls.phones WHERE id = 1 AND other = 2 AND more = 3 AND that = 4'
   )
   ```
Skipped when there is a comment in the range or the flat `init` is not one line.
If dprint itself ended a line with the operator and the flat `init` does not fit
on the next line, the operator moves to the start of that next line and the
initialiser keeps dprint's layout.

## 3. Call and `new` arguments

1. Fits on one line.   `[dprint]`
2. Two or more arguments (or a single object, array literal or arrow with an
   expression body), and every
   argument printed flat fits on its own line
   (indent + 1 level, 1 column reserved for the comma): one argument per line,
   `)` on its own line at the call's indent. A call on a single `.method(...)`
   link whose flat link fits at indent + 1 folds away from its head first
   (section 8, step 2).   `[built]`
   ```
   await createField.run(
   	{ name: field.name, validation: JSON.stringify(field.validation), id: 1 },
   	pg
   )
   assert.deepEqual(
   	phones.map(phone => phone.providerType),
   	['exotel', 'exotel', 'node', 'exotel', 'node']
   )
   await assertProvider(
   	{ name, type: 'twilio-sip', config: sipConfig(endpointA) }
   )
   await new Promise<void>(
   	(res, rej) => app.listen(0, err => (err ? rej(err) : res()))
   )
   ```
3. Otherwise, if the last argument is an object, array or function, and the
   earlier arguments are single-line and fit up to the hug: hug the last
   argument.   `[dprint]`
   ```
   createClient(pglite as unknown as PgClientLike, {
   	config: { role: null, search_path: 'app', org: orgId, extra: some.value }
   })
   ```
   A single argument that is not an object, array literal or arrow with an
   expression body (a call, a block-bodied arrow) follows this step directly;
   its own rules apply (section 5).
4. Otherwise, unless step 5 applies, one argument per line, each laid out as if it began its own line at
   the new indent (ladder applied recursively; a long object breaks by section 4).   `[built]`
5. A first argument that is a function with a multi-line body, or a multi-line
   object or array, hugs the call instead of sitting one level deeper: it
   starts beside `(`, its body stays at the call's indent, and the remaining
   arguments follow the closing brace (`}, {`, `}, 'name')`). When a
   function's first line would exceed 80 columns, its parameters break
   (section 9: a sole destructured parameter hugs, others go on one line
   between the parentheses). Left one argument per line when a comment sits
   between the arguments, when the last remaining argument is multi-line and
   not an object, array or function, when the first line of an object or array
   is already too wide, when a function's parameters cannot break, or when what
   follows the closing brace does not fit on its line. A multi-line object or
   array that is not the first argument never hugs (step 2).   `[built]`
   ```
   export default route(async({
   	params: { flowVersionId },
   	query: { wabaId },
   	pg
   }) => {
   	…
   }, {
   	method: 'get',
   	path: ['org', 'flows']
   })

   const readable = new ReadableStream({
   	async pull(controller) {
   		…
   	}
   }, { highWaterMark: 0 })
   ```
   A function with a block body that is the only multi-line argument does the
   same after the single-line arguments, with the arguments after it following
   its closing brace, when dprint did not hug it because its first line was too
   wide: the call hugs and the function's parameters break (section 9). Left one
   argument per line when another argument is multi-line, when a comment sits
   between the arguments, when the parameters cannot break, when what follows
   the brace does not fit on its line, or when the function is an arrow with an
   expression body.   `[built]`
   ```
   setupCartesiaTTSSEMock(t, async function*({
   	transcript
   }: { transcript: string }) {
   	…
   })
   ```
   Any other non-last function argument may hug; dprint decides.   `[dprint]`

## 4. Object and array literals, destructuring patterns

1. Fits on one line: `{ a, b }`, `[a, b]`.   `[dprint]`
2. Otherwise one entry per line, indented one level, closing bracket on its
   own line; the ladder applies to each entry.   `[dprint]`
3. Layout never depends on whether the source had a newline after `{`.   `[dprint]`
4. An array with a single entry never hugs (`[{`, `[[`, `[() => {`): the entry
   goes on its own line, one level deeper.   `[built]`
   ```
   customFields: [
   	{ name: 'Customer score', validation: { type: 'number' } }
   ],
   ```

## 5. Arrow functions

1. Fits on one line.   `[dprint]`
2. Block body: `params => {` on the arrow line; body on the following lines.   `[dprint]`
   An expression body is never wrapped in parentheses, bar those above.   `[built]`
3. Expression body: keep the body's first line beside the arrow when that first
   line fits; continuation lines indent one level from the arrow's line.   `[built]`
   ```
   spec => isBuiltinProvider(spec.id)
   	? spec.metadata === undefined
   	: spec.metadata !== undefined,
   ```
4. Body is a call and the arrow is the last argument: hug the call, and put the
   call's `)` right after the body's closing token.   `[built]`
   ```
   const a = await withStartFlag(() => assertWorkspace({
   	customFields: [],
   	flows: [doc],
   	startFlows: [{ name: doc.name }],
   	extra: somethingElse.value
   }))
   ```
5. If the first line of step 3 or 4 would exceed 80 columns, the body goes on the
   next line, indented one level. A sole arrow argument whose flat text fits on
   its own line goes there instead (section 3, step 2); only an arrow too wide
   for that keeps this layout.   `[dprint]`
   ```
   const y = items.map(item =>
   	doSomethingVeryLong(item.alpha, item.beta, item.gamma, item.delta, item.eps)
   )
   ```
6. A multi-line expression body is never indented to make room. When its first
   line does not fit beside the arrow, the parameters break instead
   (section 9 step 4) and the body's first line goes beside `) =>`, if that
   line fits. Single-line bodies, arrows without parentheses or parameters,
   and a sole destructured parameter keep step 5.   `[built]`
   ```
   export const describe = (
   	desc: string, fn: (ctx: TestContext) => void
   ) => _describe(desc, () => {
   	const orgId = getDefaultOrgId()
   })
   ```

## 6. Binary and logical expressions

1. Fits on one line.   `[dprint]`
2. Otherwise break before the operator: continuation lines start with the
   operator, indented one level. Applies to `&&`, `||`, `??`, `+`, `-`, `*`,
   comparisons, `in`, `instanceof`, etc.   `[dprint]` (config:
   `binaryExpression.operatorPosition: nextLine`)
   ```
   const ok = first.length > 0
   	&& second.length > 0
   	&& third.length > 0
   ```
   Same direction as the declaration rule (section 2): the operator starts the
   continuation line.

3. A cast to an object type (`x as { … }`, `x as unknown as { … }`, alone or in
   a union with `| null`) that dprint hugs: when the flat type fits on a line of
   its own one level in, `as` stays at the end of the line and the type moves
   there, instead of the hug. TypeScript does not parse an `as` that starts a
   line. Left as dprint printed it when the type does not fit there or cannot
   be flattened (a line comment or a multi-line string in it).   `[built]`
   ```
   const health = await response.json().catch(() => null) as
   	{ ready?: boolean, loading?: boolean, failed?: unknown } | null
   ```

## 7. Ternary

1. Fits on one line.   `[dprint]`
2. Otherwise `?` and `:` start their own lines, indented one level.   `[dprint]`
   ```
   cond
   	? a
   	: b
   ```
3. A conditional in the consequent or the alternate sits one level deeper than
   its parent's `?` and `:`, once per nesting level.   `[dprint]`
   ```
   cond
   	? a
   	: other
   		? b
   		: c
   ```
4. A conditional type (`T extends U ? A : B`) follows steps 1-3. dprint nests
   it and puts each branch on a line, but hugs the first `?` beside the check;
   it goes on its own line.   `[built]`
   ```
   type InnerClientOf<T> = T extends ScopedPgClient<infer U>
   	? U
   	: T extends PgClientLike
   		? T
   		: never
   ```

## 8. Member chains

A chain is a head followed by links. The head is everything before the first
`.method(...)` link, so `fetch(url)`, `this.options.logger` and `z` are heads. A
link is `.name(args)` or `?.name(args)`; a property read after a call attaches to
that link.

1. Fits on one line.   `[dprint]`
2. A single link folds away from its head, instead of dprint breaking its
   arguments or the body of an arrow, when the head is on one line and the link
   fits flat on its own line (indent + 1 level). A link that would still need a
   break (a block body, a hugged last argument, too wide) is not folded: keep
   sections 2 and 3.   `[built]`
   ```
   const stuff = (flows || [])
   	.map(flow => 'path' in flow ? loadFlowFromPath(flow.path) : flow)

   await scopedPg
   	.query('call consume_waba_webhook_events($1);', [consumerId])

   assert
   	.equal(reactionsResult.reactions.length, expectedCount, 'should be 1')
   ```
3. Two or more links and it does not fit: the head alone on the first line, then
   one link per line, indented one level. Each link's arguments follow section 3
   at that indent.   `[built]`
   ```
   export const LabelSpec = z
   	.strictObject({ name: LabelName, colourHex: ColorString.optional() })
   	.name('LabelSpec')

   const r = await fetch(url)
   	.then(res => res.json())
   	.then(data => data.items.filter(Boolean))
   	.catch(handle)
   ```
   Exception: when the head is a namespace (a bare capitalised identifier:
   `Array`, `Object`, `Promise`, not a call or a lower-case name) and every link
   fits flat on its own line, the first link stays on the head's line and each
   other link takes a line.   `[built]`
   ```
   Array.from({ length: SUB_PER_TYPE_COUNT })
   	.map((_, i) => ({ [k]: i.toString() }))
   ```
   Exception: a chain of two or more links stays as dprint hugged it when only
   the last link's hugged function argument (its body) runs over, every earlier
   link is flat, and the line it opens on fits (all of it, including what
   precedes the chain, such as `this.#active[row.id] =`). An object or array argument
   does not qualify, nor does a last link that fits flat on its own line (the
   exception above, or step 3, applies). A property read after that link
   (`.length`) belongs to it.
   A chain already split one link per line is joined again when it meets
   this.   `[built]`
   ```
   const task = Array.from({ length: writerCount }).map(async() => {
   	const c = await pool.connect()
   	c.release()
   })
   ```
   This also applies to a chain on one line that is too wide because it holds a
   template literal: dprint fitted it before the template was restored whole,
   so the head stays as written and the links go on their own lines.   `[built]`

## 9. Function and method declarations

1. Parameters fit on one line: one line.   `[dprint]`
2. A sole destructured parameter (object or array pattern, with optional type
   annotation or default) that does not fit: hug it. The properties go on one
   line, indented one level, when they fit in 80 columns there; otherwise one
   property per line.   `[built]`
   ```
   export function createAssetHttpHandler({
   	assetsPath = ASSETS_PATH, db, logger: defaultLogger
   }: ServeAssetsOptions) {
   ```
   Arrow functions follow the same rule: `async({\n\ta, b\n}: Opts) => {`.
3. Parameters that dprint put on their own lines, although the whole line the
   function opens on fits in 80 columns with them: back on that line, up to and
   including the return type and the `=> {` or `=> [` that ends it. Applies to
   one parameter or several. A return type that runs over lines, or a line that
   would be 81 columns, keeps steps 4 and 5.   `[built]`
   ```
   const prompts = baseData.skills.map((skill): RegisterPromptArgs => [
   	skill.name,
   	{ description: skill.description }
   ])
   ```
4. Two or more parameters that do not fit on the header line: all parameters
   on one line between the parentheses, indented one level, when that line fits
   in 80 columns.   `[built]`
   ```
   function sipConfig(
   	endpointId: string, auth?: { username: string, password: string }
   ) {
   ```
5. Otherwise one parameter per line, indented one level, `) {` on its own line.
   A parameter that is itself multi-line, or a comment between parameters,
   also keeps this layout.   `[dprint]`

Applies to function parameters only; call arguments follow section 3.

## 10. Imports and exports

1. Fits on one line.   `[dprint]`
2. Otherwise `{`, one specifier per line indented one level, `} from '...'`.
   A lone specifier is broken the same way by the post-processor (section 16
   step 8).   `[dprint]`
3. Import ordering is not layout: `simple-import-sort` owns it.

## 11. Types

1. Union / intersection: fits on one line, else one member per line with a
   leading `|` / `&`.   `[dprint]`
   A union with an object member (`{ … }`) that does not fit on one line, after
   a type alias's `=` or a property, parameter or variable's `:`, is laid out
   the same way instead of dprint's hug (`{ … } | {` … `} | { … }`). The first
   member stays on the head line when it fits there flat in 80 columns; when
   it does not it starts the next line, after a `|`, like the rest. A member
   that does not fit on its line keeps its own multi-line layout. Left as dprint
   printed it: a comment in the union, a return type, a type argument.   `[built]`
   ```
   type AppStateSyncResult = { type: 'success', version: number }
   	| { type: 'need-keys', missingKeyIds: string[] }
   	| { type: 'error', error: Error }

   type Result =
   	| { type: 'success', version: number, payload: SomeLongTypeName<Args> }
   	| { type: 'error', error: Error }
   ```
2. Type literals and interfaces: single-line members separated by commas,
   multi-line members separated by nothing (no `;`).   `[dprint]`
3. Generic parameter lists: one line, else one per line.   `[dprint]`
4. A class whose `extends` or `implements` clause (only one of the two) does
   not fit on the class line: the clause goes on its own line one level in when
   it fits there, flat (dprint).   `[dprint]`
   ```
   export class WhatsAppBusinessAPI
   	implements CommonPlatformAPI<WABAMetadataOrEmpty> {
   ```
   When it does not fit there either, the keyword stays on the class line and
   the type arguments break, one per line, closed by `> {` at the class's
   indent, instead of dprint's keyword on a line of its own with its arguments
   two levels in. A multi-line argument moves out with them. Left as dprint
   printed it when both clauses are present, when the clause has no type
   arguments, when the class line up to `<` or an argument is wider than 80
   columns, when a comment sits in the heritage, or when an argument holds a
   multi-line template.   `[built]`
   ```
   export class SilenceChecker extends TransformStream<
   	SilenceCheckerEvent,
   	LLMStaticInput | InstructionTurn
   > {
   ```

## 12. Control flow

1. `if(cond) {`, `for(...) {`, `while(cond) {`: condition fits on one line.   `[dprint]`
2. Otherwise break the condition by section 6, with `) {` on its own line.   `[dprint]`
3. `else`/`catch`/`finally` go on the line of the previous `}`.   `[dprint]`
4. Braces are always required.

## 13. JSX

1. Element with attributes that fit: one line.   `[dprint]`
2. Otherwise one attribute per line, indented one level, and the closing `>` or
   `/>` on the last attribute's line.   `[dprint]`
3. Text children wrap at 80 columns.   `[dprint]`
4. A `{`template`}` child keeps its text exactly as written (see section 0).   `[built]`

## 14. Order in which rules are applied (post-processor)

0. Before dprint: a parenthesised arrow body loses its parentheses, unless it
   is a conditional, an arrow, JSX, an object literal, a sequence, starts with
   `{` or has a comment inside them (section 5).   `[built]`
1. dprint formats the file (width-only layout).
2. Template literals are restored verbatim from the source.   `[built]`
3. Section 11 step 4 (class heritage), then section 2 steps 2-3 (break before
   the operator), then section 6 step 3 (casts), then section 7 step 4
   (conditional types).   `[built]`
4. Section 8 steps 2-3 (chains, folding a single link).   `[built]`
5. Section 3 step 5 (hug a first-argument function, object or array, or the
   only multi-line function).   `[built]`
6. Section 9 steps 2-4 (hug a sole destructured parameter; parameters back on
   the opening line; pack parameters).   `[built]`
7. Section 3 (one argument per line).   `[built]`
8. Section 5 steps 3-4 and 6 (arrow body beside the arrow, breaking the parameters).   `[built]`
9. Section 4 step 4 (sole array entry on its own line).   `[built]`
10. Section 10 (a lone import/export specifier on its own line).   `[built]`
11. Section 16 (comments wrap at the width).   `[built]`
12. The plugin diffs the result against the source and reports/fixes.

An argument, link or entry is laid out at its real indent: dprint formats it as
a snippet, narrowed until every later line fits the width.

Each step is applied repeatedly until nothing changes, and the whole pipeline
must be a fixpoint: formatting its own output changes nothing.

## 15. Not layout (left to other rules)

Blank lines between statements (`padding-line-between-statements`), import
order, JSX hygiene (`jsx-curly-brace-presence`, `jsx-self-closing-comp`).

## 16. Comments and strings

Comments are wrapped by the formatter; what it cannot wrap is reported.

1. A `//` comment line wider than 80 columns breaks at the last space that
   fits. Lines of one comment (consecutive `//` lines at one indentation) form
   a paragraph: the overflow joins the start of the next line when that is a
   plain `//` text line, and carries on down the paragraph only until a line
   fits. Lines that are blank, indented, list items, `@tags`, fences, tables
   or directives (`eslint`, `oxlint`, `@ts-`, `#region`, ...) never take the
   overflow; it stays on a line of its own.   `[built]`
   ```
   // hx-trigger, because the error message element (with the retry button) needs
   // to be inserted into the DOM first, before HTMX can find the retry button
   // and attach the event listener to it.
   ```
2. A list item wraps under its marker and never merges with the line after it.
   Fenced code, indented lines and directives are left as written.   `[built]`
3. A trailing comment on a line wider than 80 columns moves to its own line
   above the code, at the code's indent, and is wrapped. It stays put when the
   code alone does not fit.   `[built]`
4. A one-line `/** ... */` block wider than 80 columns becomes a multi-line
   block. Lines of a `*`-guttered block wrap like step 1, with the gutter kept.
   A block without a gutter, a JSX comment and a comment followed by code are
   left as written.   `[built]`
5. Words wider than the width (URLs, identifiers) keep a line to themselves.
6. The comment pass runs after every layout rule, so a comment that moved a
   level deeper is refitted.
7. Strings are never changed by the formatter. A string, JSX text or word that
   still passes 80 columns is reported by `@stylistic/max-len` (templates, URLs,
   regular expression literals, the `from '…'` line of an import or export, and
   directive comments are exempt) and fixed by hand.
8. Section 10: dprint never breaks a lone specifier, so a single-specifier
   `import { x } from '...'` or `export { x } from '...'` wider than 80 columns
   becomes `import {\n\tx\n} from '...'`.   `[built]`
