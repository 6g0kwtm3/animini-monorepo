import { rule as noUnusedReturnValues } from "./no-unused-return-values"
import { rule as mustIncludeDataKey } from "./rule-must-include-data-key"
import { rule as nameContext } from "./rule-name-context"

import type { ESLint, Rule } from "eslint"

const plugin: ESLint.Plugin = {
	meta: { name: "@animedes/eslint-plugin-jsx" },
	rules: {
		"rule-must-include-data-key":
			mustIncludeDataKey as unknown as Rule.RuleModule,
		"name-context": nameContext,
		"no-unused-return-values":
			noUnusedReturnValues as unknown as Rule.RuleModule,
	},
}

export default {
	configs: {
		recommended: {
			name: "@animedes/eslint-plugin-jsx/recommended",
			plugins: { "@animedes/eslint-plugin-jsx": plugin },
			rules: {
				"@animedes/eslint-plugin-jsx/rule-must-include-data-key": "error",
				"@animedes/eslint-plugin-jsx/name-context": "error",
				"@animedes/eslint-plugin-jsx/no-unused-return-values": "error",
			},
		},
	},
} satisfies ESLint.Plugin
