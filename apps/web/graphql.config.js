/** @type {import("graphql-config").IGraphQLConfig} */
export default {
	schema: [
		"./schema.graphql",
		"../../node_modules/relay-compiler/relay-extensions.graphql",
	],
	documents: "./app/**/*.{ts,tsx}",
}
