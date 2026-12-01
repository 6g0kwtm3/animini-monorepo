// @boundaries-ignore source-exported private packages
import { mapValue, type Value } from "@anitrove/unstyled/value"

import colors from "./design-colors.ts"
import * as tokens from "./design-tokens.ts"

// @boundaries-ignore source-exported private packages
import type { RawStyles } from "@anitrove/unstyled"
import type { Property } from "csstype"

export function typescale(scale: Value<keyof typeof tokens.typescale>) {
	return {
		fontSize: mapValue(scale, (scale) => tokens.typescale[scale].fontSize),
		fontWeight: mapValue(scale, (scale) => tokens.typescale[scale].fontWeight),
		letterSpacing: mapValue(
			scale,
			(scale) => tokens.typescale[scale].letterSpacing
		),
		lineHeight: mapValue(scale, (scale) => tokens.typescale[scale].lineHeight),
	}
}

export function contrast(value: string): Record<`--${string}`, string>
export function contrast(
	value: Value<string>
): Record<`--${string}`, Value<string>>
export function contrast(
	value: Value<string>
): Record<`--${string}`, Value<string>> {
	return Object.fromEntries(
		Object.keys(colors.dark).flatMap(
			(key): [`--${string}`, Value<string>][] => {
				return [
					[
						`--${key}-light`,
						mapValue(value, (value) => `var(--${key}-light-${value})`),
					],
					[
						`--${key}-dark`,
						mapValue(value, (value) => `var(--${key}-dark-${value})`),
					],
				]
			}
		)
	)
}

export function theme(value: string): Record<`--${string}`, string>
export function theme(
	value: Value<string>
): Record<`--${string}`, Value<string>>
export function theme(
	value: Value<string>
): Record<`--${string}`, Value<string>> {
	return Object.fromEntries(
		Object.keys(colors.dark).map((key): [`--${string}`, Value<string>] => {
			return [`--${key}`, mapValue(value, (value) => `var(--${key}-${value})`)]
		})
	)
}

export const marginX = (value: Value<Property.MarginInline | undefined>) => {
	return { marginInline: value } satisfies RawStyles
}

export const marginEnd = (
	value: Value<Property.MarginInlineEnd | undefined>
) => {
	return { marginInlineEnd: value } satisfies RawStyles
}

export const marginStart = (
	value: Value<Property.MarginInlineStart | undefined>
) => {
	return { marginInlineStart: value } satisfies RawStyles
}

export const marginY = (value: Value<Property.MarginBlock | undefined>) => {
	return { marginBlock: value } satisfies RawStyles
}

export const paddingX = (value: Value<Property.PaddingInline | undefined>) => {
	return { paddingInline: value } satisfies RawStyles
}

export const paddingY = (value: Value<Property.PaddingBlock | undefined>) => {
	return { paddingBlock: value } satisfies RawStyles
}

export const paddingBottom = (
	value: Value<Property.PaddingInlineEnd | undefined>
) => {
	return { paddingInlineEnd: value } satisfies RawStyles
}

export const truncate = {
	overflow: "hidden",
	textOverflow: "ellipsis",
	whiteSpace: "nowrap",
} satisfies RawStyles

export function lineClamp(lines: Value<number>) {
	return {
		overflow: "hidden",
		display: "-webkit-box",
		"-webkit-box-orient": "vertical",
		"-webkit-line-clamp": lines,
	}
}
