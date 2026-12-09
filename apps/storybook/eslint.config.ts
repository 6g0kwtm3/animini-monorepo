// @ts-check
import base from "@animedes/eslint-config"
import react from "@animedes/eslint-config-react"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)

const storybook =
	// oxlint-disable-next-line typescript/consistent-type-assertions
	require("eslint-plugin-storybook") as typeof import("eslint-plugin-storybook").default

export default [
	{ ignores: ["storybook-static/"] },
	...base,
	...react,
	...storybook.configs["flat/recommended"],
]
