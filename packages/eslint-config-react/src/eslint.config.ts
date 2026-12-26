// @ts-check

import jsx from "@animedes/eslint-plugin-jsx"
import reactStable from "@animedes/eslint-plugin-react-stable"
import oxlintConfig from "@animedes/oxlint-config/oxlintrc.json" with { type: "json" }
import oxlint from "eslint-plugin-oxlint"
import { default as reactPlugin } from "eslint-plugin-react"

/**
 * React and JSX rules expect a JavaScript AST, so they must not be applied to
 * files linted with another language - `package.json` among them.
 */
const sourceFiles = [
	"**/*.cjs",
	"**/*.js",
	"**/*.mjs",
	"**/*.mts",
	"**/*.ts",
	"**/*.tsx",
] as const

export default [
	{ ...reactPlugin.configs.flat.recommended, files: [...sourceFiles] },
	{ ...reactPlugin.configs.flat["jsx-runtime"], files: [...sourceFiles] },
	{ ...jsx.configs.recommended, files: [...sourceFiles] },
	{ ...reactStable.configs.recommended, files: [...sourceFiles] },
	{
		name: "eslint-config-react",
		files: [...sourceFiles],
		settings: { react: { version: "19" } },
		rules: { "react/jsx-no-leaked-render": "error" },
	},
	...oxlint.buildFromOxlintConfig(oxlintConfig),
]
