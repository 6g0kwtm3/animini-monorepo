// @ts-check

// @boundaries-ignore source-exported private packages
import base from "eslint-config"
// @boundaries-ignore source-exported private packages
import react from "eslint-config-react"

import type { Linter } from "eslint"

const config: Linter.Config[] = [...base, ...react]
export default config
