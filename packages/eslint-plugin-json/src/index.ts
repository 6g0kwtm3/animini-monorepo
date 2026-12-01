import json from "@eslint/json"

import { rule as packageNameScope } from "./rule-package-name-scope"

import type { ESLint } from "eslint"

const plugin: ESLint.Plugin = {
	meta: { name: "@animedes/eslint-plugin-json" },
	rules: { "package-name-scope": packageNameScope },
}

export default {
	configs: {
		recommended: {
			name: "@animedes/eslint-plugin-json/recommended",
			files: ["**/package.json"],
			language: "json/json",
			plugins: { json, "@animedes/eslint-plugin-json": plugin },
			rules: { "@animedes/eslint-plugin-json/package-name-scope": "error" },
		},
	},
} satisfies ESLint.Plugin
