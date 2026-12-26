import { rule as requireTopLevelArgument } from "./rule-require-top-level-argument"

import type { ESLint, Rule } from "eslint"

const plugin: ESLint.Plugin = {
	meta: { name: "eslint-plugin-react-stable" },
	rules: {
		"require-top-level-argument":
			// oxlint-disable-next-line typescript/consistent-type-assertions
			requireTopLevelArgument as unknown as Rule.RuleModule,
	},
}

export default {
	configs: {
		recommended: {
			name: "eslint-plugin-react-stable/recommended",
			plugins: { "eslint-plugin-react-stable": plugin },
			rules: {
				"eslint-plugin-react-stable/require-top-level-argument": "error",
			},
		},
	},
} satisfies ESLint.Plugin
