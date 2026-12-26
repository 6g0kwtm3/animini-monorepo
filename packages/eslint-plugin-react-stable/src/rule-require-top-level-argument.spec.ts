import * as typescriptParser from "@typescript-eslint/parser"
import { createRuleTester } from "eslint-vitest-rule-tester"
import { test } from "vitest"

import { rule } from "./rule-require-top-level-argument"

const { valid, invalid } = createRuleTester({
	rule,
	languageOptions: { parser: typescriptParser },
})

test("accepts an argument imported at the top level", async () => {
	await valid(`import { stable } from "@animedes/react-stable"
import { options } from "./options"

stable(options)`)
})

test("accepts top-level const, let, var, function and class declarations", async () => {
	await valid(`import { stable } from "@animedes/react-stable"

const constant = 1
let mutable = 2
var legacy = 3
function declared() {}
class DeclaredClass {}

stable(constant)
stable(mutable)
stable(legacy)
stable(declared)
stable(DeclaredClass)`)
})

test("accepts a top-level binding referenced from inside a nested function", async () => {
	await valid(`import { stable } from "@animedes/react-stable"

const options = {}

function Component() {
	return function render() {
		return stable(options)
	}
}`)
})

test("accepts a member expression on a top-level binding", async () => {
	await valid(`import { stable } from "@animedes/react-stable"

const config = { DEFAULTS: {}, a: { b: {} } }
const KEY = "DEFAULTS"

stable(config.DEFAULTS)
stable(config[KEY])
stable(config.a.b)`)
})

test("accepts a member expression read from inside a nested function", async () => {
	await valid(`import { stable } from "@animedes/react-stable"

const config = { DEFAULTS: {} }

function Component() {
	return stable(config.DEFAULTS)
}`)
})

test("accepts an aliased stable import as callee", async () => {
	await valid(`import { stable as s } from "@animedes/react-stable"

const options = {}

s(options)`)
})

test("ignores stable imported from another source", async () => {
	await valid(`import { stable } from "some-other-library"

stable(() => {})
stable({})`)
})

test("ignores an unbound stable identifier", async () => {
	await valid(`stable({})`)
})

test("ignores stable passed as a value without being called", async () => {
	await valid(`import { stable } from "@animedes/react-stable"

const handlers = [stable]`)
})

test("ignores a namespace-member call", async () => {
	await valid(`import * as reactStable from "@animedes/react-stable"

reactStable.stable({})`)
})

test("accepts any argument when stable() is called at the top level", async () => {
	await valid(`import { stable } from "@animedes/react-stable"

stable(() => {})
stable({})
stable([])`)
})

test("reports an inline arrow function", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

function Component() {
	return stable(() => {})
}`,
		errors: [
			{ messageId: "top-level-binding-required", data: { name: "() => {}" } },
		],
	})
})

test("reports a call expression argument", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

declare const useMemo: (fn: () => number, deps: readonly unknown[]) => number
declare const useCallback: (fn: () => number, deps: readonly unknown[]) => number

function Component() {
	stable(useMemo(() => 1, []))
	stable(useCallback(() => 1, []))
}`,
		errors: [
			{
				messageId: "top-level-binding-required",
				data: { name: "useMemo(() => 1, [])" },
			},
			{
				messageId: "top-level-binding-required",
				data: { name: "useCallback(() => 1, [])" },
			},
		],
	})
})

test("reports object and array literals", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

function Component() {
	stable({})
	stable([])
}`,
		errors: [
			{ messageId: "top-level-binding-required", data: { name: "{}" } },
			{ messageId: "top-level-binding-required", data: { name: "[]" } },
		],
	})
})

test("reports a function-local variable", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

function Component() {
	const local = {}
	return stable(local)
}`,
		errors: [
			{ messageId: "top-level-binding-required", data: { name: "local" } },
		],
	})
})

test("reports a parameter", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

function Component(props: { value: number }) {
	return stable(props)
}`,
		errors: [
			{ messageId: "top-level-binding-required", data: { name: "props" } },
		],
	})
})

test("reports a local shadowing a top-level binding", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

const options = {}

function Component() {
	const options = { fresh: true }
	return stable(options)
}`,
		errors: [
			{ messageId: "top-level-binding-required", data: { name: "options" } },
		],
	})
})

test("reports a member expression whose object is a local binding", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

function Component() {
	const config = { DEFAULTS: {} }
	return stable(config.DEFAULTS)
}`,
		errors: [
			{
				messageId: "top-level-binding-required",
				data: { name: "config.DEFAULTS" },
			},
		],
	})
})

test("reports a member expression whose object shadows a top-level binding", async () => {
	await invalid({
		code: `import { stable } from "@animedes/react-stable"

const config = { DEFAULTS: {} }

function Component() {
	const config = { DEFAULTS: {} }
	return stable(config.DEFAULTS)
}`,
		errors: [
			{
				messageId: "top-level-binding-required",
				data: { name: "config.DEFAULTS" },
			},
		],
	})
})

test("reports an aliased stable callee with a non-top-scope argument", async () => {
	await invalid({
		code: `import { stable as s } from "@animedes/react-stable"

function Component() {
	const local = {}
	return s(local)
}`,
		errors: [
			{ messageId: "top-level-binding-required", data: { name: "local" } },
		],
	})
})
