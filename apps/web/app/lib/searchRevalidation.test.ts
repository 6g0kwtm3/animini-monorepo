import { describe, expect, it } from "vitest"

import { shouldRevalidateListSearch } from "./searchRevalidation"

import type { ShouldRevalidateFunctionArgs } from "react-router"

const LIST_PATH = "/user/canary/mangalist"

const nav = (
	currentSearch: string,
	nextSearch: string
): ShouldRevalidateFunctionArgs => ({
	currentUrl: new URL(LIST_PATH + currentSearch, "http://localhost"),
	nextUrl: new URL(LIST_PATH + nextSearch, "http://localhost"),
	currentParams: {},
	nextParams: {},
	defaultShouldRevalidate: true,
})

void describe("shouldRevalidateListSearch", () => {
	it("skips the loaders when only q changed", () => {
		expect(shouldRevalidateListSearch(nav("?q=", "?q=contained"))).toBe(false)
	})

	it("re-runs the loaders when q changed alongside a reordered duplicate param", () => {
		// The first sort value changed, so the list must load with the new mode.
		expect(
			shouldRevalidateListSearch(
				nav(
					"?q=rating&sort=popularity&sort=start_date",
					"?q=popularity&sort=start_date&sort=popularity"
				)
			)
		).toBe(true)
	})

	it("keeps the default when q did not change", () => {
		expect(shouldRevalidateListSearch(nav("?sort=a", "?sort=a"))).toBe(true)
	})

	it("does not confuse encoded separators with multiple parameters", () => {
		// The next URL holds one sort value whose decoded text embeds the old
		// tuple separators; a joined-string comparison would call them equal.
		expect(
			shouldRevalidateListSearch(nav("?q=x&sort=a", "?q=y&sort=a%01sort%00b"))
		).toBe(true)
	})

	it("keeps the default on a pathname change", () => {
		expect(
			shouldRevalidateListSearch({
				...nav("?q=", "?q=contained"),
				nextUrl: new URL(
					"/user/canary/animelist?q=contained",
					"http://localhost"
				),
			})
		).toBe(true)
	})
})
