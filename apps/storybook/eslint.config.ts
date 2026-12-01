// @ts-check
// @boundaries-ignore source-exported private packages
import base from "eslint-config"
// @boundaries-ignore source-exported private packages
import react from "eslint-config-react"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)

const storybook =
	require("eslint-plugin-storybook") as typeof import("eslint-plugin-storybook").default

export default [
	{ ignores: ["storybook-static/"] },
	...base,
	...react,
	...storybook.configs["flat/recommended"],
]
