/** @type {import("graphql-config").IGraphQLConfig} */
export default {
	schema: [
		"./apps/web/schema.graphql",
		"./node_modules/relay-compiler/relay-extensions.graphql",
	],
	documents: "./apps/web/app/**/*.{ts,tsx}",
}
