import * as typescriptParser from "@typescript-eslint/parser"
import { createRuleTester } from "eslint-vitest-rule-tester"
import { test } from "vitest"

import { rule } from "./rule-unused-fields"

const { valid, invalid } = createRuleTester({
	rule,
	languageOptions: { ecmaVersion: 6, parser: typescriptParser },
})

test("allows aliased fragment spread whose alias is used via member access", async () => {
	await valid(`
		graphql\`fragment Foo on Page {
			...Component_fragment @alias(as: "component")
		}\`;
		console.log(data.component);
	`)
})

test("allows aliased fragment spread whose alias is destructured", async () => {
	await valid(`
		graphql\`fragment Foo on Page {
			...Component_fragment @alias(as: "component")
		}\`;
		const { component } = data;
	`)
})

test("allows aliased fragment spread whose alias is read via dotAccess", async () => {
	await valid(`
		graphql\`fragment Foo on Page {
			...Component_fragment @alias(as: "component")
		}\`;
		dotAccess(data, 'component');
	`)
})

test("allows aliased fragment spread whose alias is read via getByPath", async () => {
	await valid(`
		graphql\`fragment Foo on Page {
			...Component_fragment @alias(as: "component")
		}\`;
		getByPath(data, ['component']);
	`)
})

test("allows multiple aliased fragment spreads whose aliases are all used", async () => {
	await valid(`
		graphql\`fragment Foo on Page {
			...ComponentA_fragment @alias(as: "a")
			...ComponentB_fragment @alias(as: "b")
		}\`;
		console.log(data.a, data.b);
	`)
})

test("reports aliased fragment spread whose alias is not used", async () => {
	await invalid({
		code: `
			graphql\`fragment Foo on Page {
				...Component_fragment @alias(as: "component")
			}\`;
			doSomethingElse(data);
		`,
		errors: [
			{
				message:
					"This queries for the field `component` but this file does not seem to use it directly.",
			},
		],
	})
})

test("reports aliased fragment spread when raw name is used instead of alias", async () => {
	await invalid({
		code: `
			graphql\`fragment Foo on Page {
				...Component_fragment @alias(as: "component")
			}\`;
			console.log(data.Component_fragment);
		`,
		errors: [
			{
				message:
					"This queries for the field `component` but this file does not seem to use it directly.",
			},
		],
	})
})

test("allows a fragment read in a single top-level function", async () => {
	await valid(`
		graphql\`fragment Foo on Page { name }\`;
		function useFoo(data) {
			return data.name;
		}
	`)
})

test("allows different fragments read in different top-level functions", async () => {
	await valid(`
		graphql\`fragment Foo on Page { name }\`;
		graphql\`fragment Bar on Page { title }\`;
		function a(data) { return data.name; }
		function b(data) { return data.title; }
	`)
})

test("allows reads inside nested helpers of the same top-level function", async () => {
	await valid(`
		graphql\`fragment Foo on Page { name }\`;
		function useFoo(data) {
			function inner() { return data.name; }
			return inner();
		}
	`)
})

test("allows a module-scope fragment whose fields are read in multiple functions", async () => {
	await valid(`
		graphql\`fragment Foo on Page { name }\`;
		function a(data) { return data.name; }
		function b(data) { return data.name; }
	`)
})

test("allows a module-scope fragment read at module scope and in a function", async () => {
	await valid(`
		graphql\`fragment Foo on Page { name }\`;
		console.log(data.name);
		function a(data) { return data.name; }
	`)
})

test("allows a fragment declared in a function whose fields are read in that function", async () => {
	await valid(`
		function useFoo(data) {
			graphql\`fragment Foo on Page { name }\`;
			return data.name;
		}
	`)
})

test("allows a fragment declared in a function whose fields are read by a nested helper", async () => {
	await valid(`
		function useFoo(data) {
			graphql\`fragment Foo on Page { name }\`;
			function inner() { return data.name; }
			return inner();
		}
	`)
})

test("allows a fragment declared in a function whose fields are also read outside it", async () => {
	await valid(`
		function useFoo(data) {
			graphql\`fragment Foo on Page { name }\`;
			return data.name;
		}
		console.log(data.name);
	`)
})

test("reports a fragment declared in a function whose fields are only read outside it", async () => {
	await invalid({
		code: `
			function useFoo(data) {
				graphql\`fragment Foo on Page { name }\`;
				return dataOther.value;
			}
			console.log(data.name);
		`,
		errors: [
			{ messageId: "unused-field-in-function", data: { field: "name" } },
		],
	})
})

test("allows a fragment declared in a nested function whose fields are read in that nested function", async () => {
	await valid(`
		function useFoo(data) {
			function inner() {
				graphql\`fragment Foo on Page { name }\`;
				return data.name;
			}
			return inner();
		}
	`)
})

test("reports a fragment declared in a nested function whose fields are only read in the outer function", async () => {
	await invalid({
		code: `
			function useFoo(data) {
				function inner() {
					graphql\`fragment Foo on Page { name }\`;
				}
				inner();
				return data.name;
			}
		`,
		errors: [
			{ messageId: "unused-field-in-function", data: { field: "name" } },
		],
	})
})

test("reports a fragment declared in a function whose fields are never used", async () => {
	await invalid({
		code: `
			function useFoo(data) {
				graphql\`fragment Foo on Page { name }\`;
				return dataOther.value;
			}
		`,
		errors: [
			{ messageId: "unused-field-in-function", data: { field: "name" } },
		],
	})
})

test("allows a query declared in a function whose fields are read outside it", async () => {
	await valid(`
		function useFoo(data) {
			graphql\`query FooQuery { name }\`;
			return dataOther.value;
		}
		console.log(data.name);
	`)
})

test("reports a query declared in a function whose fields are never used", async () => {
	await invalid({
		code: `
			function useFoo(data) {
				graphql\`query FooQuery { name }\`;
				return dataOther.value;
			}
		`,
		errors: [{ messageId: "unused-field", data: { field: "name" } }],
	})
})
