import { rule as mustColocateFragmentSpreads } from "./rule-must-colocate-fragment-spreads"
import { rule as requireAliasOnFragmentSpread } from "./rule-require-alias-on-fragment-spread"
import { rule as requireRawResponseTypeOnOperationDefinition } from "./rule-require-raw-response-type-on-operation-definition"
import { rule as requireThrowOnFieldError } from "./rule-require-throw-on-field-error"
import { rule as requireVersionArg } from "./rule-require-version-arg"
import { rule as sortFragmentSpreads } from "./rule-sort-fragment-spreads"
import { rule as unusedFields } from "./rule-unused-fields"

import type { ESLint } from "eslint"

const plugin: ESLint.Plugin = {
	meta: { name: "@animedes/eslint-plugin-relay" },
	rules: {
		"unused-fields": unusedFields,
		"must-colocate-fragment-spreads": mustColocateFragmentSpreads,
		"require-alias-on-fragment-spread": requireAliasOnFragmentSpread,
		"require-throw-on-field-error": requireThrowOnFieldError,
		"require-raw-response-type-on-operation-definition":
			requireRawResponseTypeOnOperationDefinition,
		"require-version-arg": requireVersionArg,
		"sort-fragment-spreads": sortFragmentSpreads,
	},
}

export default {
	configs: {
		recommended: {
			name: "@animedes/eslint-plugin-relay/recommended",
			plugins: { "@animedes/eslint-plugin-relay": plugin },
			rules: {
				"@animedes/eslint-plugin-relay/unused-fields": "error",
				"@animedes/eslint-plugin-relay/must-colocate-fragment-spreads": "error",
				"@animedes/eslint-plugin-relay/require-alias-on-fragment-spread": "error",
				"@animedes/eslint-plugin-relay/require-throw-on-field-error": "error",
				"@animedes/eslint-plugin-relay/require-raw-response-type-on-operation-definition":
					"error",
				"@animedes/eslint-plugin-relay/require-version-arg": "error",
				"@animedes/eslint-plugin-relay/sort-fragment-spreads": "error",
			},
		},
	},
} satisfies ESLint.Plugin
