import dprint from '@ben_12/eslint-plugin-dprint'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { createCache } from './cache.mjs'
import { layout, unwrapArrowBodies } from './dprint-layout.mjs'

// dprint always prints `async (x) =>` and `catch {}`, and has no option for
// `async(x) =>` or `catch{}`, which is our house style. Drop only the
// diagnostics that insert those spaces.
// It also lays out arguments and arrow bodies differently from us, so its
// output goes through ./dprint-layout.mjs before the plugin diffs it.
// ponytail: if dprint ever adds options for these, delete this wrapper and
// load @ben_12/eslint-plugin-dprint directly.
const typescript = dprint.rules.typescript

// the plugin calls `format` through its module exports on every run
const require = createRequire(import.meta.url)
const dprintModule
	= require('@ben_12/eslint-plugin-dprint/dist/lib/dprint/dprint.js')
const format = dprintModule.format

// the result depends on this code, on what it runs on, and on the file
const cache = createCache(
	join(process.cwd(), 'node_modules', '.cache', 'oxlint-config'),
	[
		readFileSync(new URL(import.meta.url), 'utf8'),
		readFileSync(new URL('./dprint-layout.mjs', import.meta.url), 'utf8'),
		...['@ben_12/eslint-plugin-dprint', '@dprint/typescript', 'oxc-parser']
			.map(name => require(`${name}/package.json`).version)
	].join('\n')
)

dprintModule.format = (
	configFile,
	config,
	hostConfigs,
	filePath,
	fileText,
	configName,
	formatterInput
) => {
	if(configName !== 'typescript') {
		return format(
			configFile,
			config,
			hostConfigs,
			filePath,
			fileText,
			configName,
			formatterInput
		)
	}

	return cache.run(
		JSON.stringify([filePath, config, configFile, hostConfigs]),
		fileText,
		() => {
			const source = unwrapArrowBodies(fileText, filePath)
			const formatted = format(
				configFile,
				config,
				hostConfigs,
				filePath,
				source,
				configName,
				formatterInput
			)
			return layout(formatted, {
				filename: filePath,
				source,
				lineWidth: config.lineWidth,
				indentWidth: config.indentWidth,
				formatSnippet: (snippet, lineWidth) => format(
					configFile,
					{ ...config, lineWidth },
					hostConfigs,
					filePath,
					snippet,
					configName,
					formatterInput
				)
			})
		}
	)
}

export default {
	meta: { name: 'dprint' },
	rules: {
		extended: {
			...typescript,
			create(context) {
				const { sourceCode } = context
				const wrapped = Object.create(context, {
					report: {
						value(descriptor) {
							if(!isHouseStyleSpace(descriptor.loc)) {
								context.report(descriptor)
							}
						}
					}
				})
				return typescript.create(wrapped)

				function isHouseStyleSpace({ start, end }) {
					// an "add" difference has an empty range
					if(start.line !== end.line || start.column !== end.column) {
						return false
					}

					const index = sourceCode.getIndexFromLoc(start)
					const { text } = sourceCode
					const keyword = text.slice(index - 5, index)
					return (keyword === 'async' && text[index] === '(')
						|| (keyword === 'catch' && text[index] === '{')
				}
			}
		}
	}
}
