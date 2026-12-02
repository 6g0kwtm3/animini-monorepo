// @ts-check

import base from "@animedes/eslint-config"
import react from "@animedes/eslint-config-react"

import type { Linter } from "eslint"

const config: Linter.Config[] = [...base, ...react]
export default config
