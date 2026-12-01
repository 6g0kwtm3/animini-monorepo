// @boundaries-ignore source-exported private packages
import { numberOrStringToString } from "utilities"

import type { OutStyles } from "./unstyled-print.ts"

export type Vars<Vars extends Record<string, number | string>> = {
	[K in keyof Vars]: Var<Vars[K]>
}

export class Var<T extends number | string> {
	public $T!: T
	/** @internal */
	public name: `--${string}`
	constructor(name: `--${string}`) {
		this.name = name
	}
}

export function is<T extends number | string>(
	_var: Var<T>,
	...values: readonly [T, ...T[]]
) {
	return `@container ${values.map((value) => `style(${_var.name}: ${numberOrStringToString(value)})`).join(" or ")}`
}

export function provide<T extends number | string>(
	_var: Var<T>,
	value: T
): OutStyles {
	return {
		preCompiledStyles: {},
		dynamicVars: { [_var.name]: numberOrStringToString(value) },
	}
}
