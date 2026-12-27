// @vitest-environment happy-dom
// Repro for: typing in "Search list" on /user/:userName/:typelist/:selected
// navigates away from the selected tab, dropping it from the pathname.
import { act, createElement, useEffect } from "react"
import { createRoot } from "react-dom/client"
import { Link, Outlet, createRoutesStub, useLocation } from "react-router"
import { afterEach, describe, expect, it } from "vitest"

import { ListSearchForm, swallowAbort } from "./ListSearch"

import type { MatchableMedia } from "./query"

interface Seen {
	pathname: string
	search: string
}

let seen: null | Seen = null

function Probe() {
	const location = useLocation()
	useEffect(() => {
		seen = { pathname: location.pathname, search: location.search }
	})
	return null
}

function TypelistRoute() {
	// Mirrors apps/web/app/routes/UserList/route.tsx: the search form lives in
	// the :typelist route's Actions, above the :selected? child route, with the
	// tab links (UserListTabs) switching the :selected segment.
	return createElement(
		"div",
		null,
		createElement(ListSearchForm),
		createElement(Link, { to: "Watching" }, "Watching"),
		createElement(Outlet)
	)
}

function SelectedRoute() {
	return createElement(Probe)
}

// Mirrors apps/web/app/routes.ts: user/:userName -> :typelist -> :selected?
const Stub = createRoutesStub([
	{
		path: "/user/:userName/:typelist",
		Component: TypelistRoute,
		children: [{ path: ":selected?", Component: SelectedRoute }],
	},
])

// Dedicated stub for the pending-tab repro: the :selected? loader keeps the
// tab-switch navigation pending (the second loader call never resolves), so
// the test can type in the search while the tab change is still in flight.
let loaderCalls = 0
const PendingStub = createRoutesStub([
	{
		path: "/user/:userName/:typelist",
		Component: TypelistRoute,
		children: [
			{
				path: ":selected?",
				Component: SelectedRoute,
				HydrateFallback: () => null,
				loader: () => {
					loaderCalls += 1
					// The tab switch's loader never settles, keeping that
					// navigation pending for the rest of the test.
					return loaderCalls === 2
						? new Promise<void>(() => {
								/* never settles */
							})
						: null
				},
			},
		],
	},
])

let root: null | ReturnType<typeof createRoot> = null
let host: HTMLDivElement | null = null

afterEach(() => {
	act(() => root?.unmount())
	root = null
	host?.remove()
	host = null
	seen = null
	loaderCalls = 0
})

type RoutesStub = ReturnType<typeof createRoutesStub>

function mountAt(entry: string, stub: RoutesStub = Stub): HTMLDivElement {
	seen = null
	const div = document.createElement("div")
	host = div
	document.body.append(div)
	act(() => {
		root = createRoot(div)
		root.render(createElement(stub, { initialEntries: [entry] }))
	})
	return div
}

function searchInput(div: HTMLDivElement): HTMLInputElement {
	const input = div.querySelector<HTMLInputElement>("input[type=search]")
	if (input == null) {
		throw new Error("Search list input not found")
	}
	return input
}

function renderAt(entry: string, stub: RoutesStub = Stub): HTMLInputElement {
	return searchInput(mountAt(entry, stub))
}

function type(input: HTMLInputElement, value: string) {
	act(() => {
		// React's value tracker only sees changes made through the native setter.
		Object.getOwnPropertyDescriptor(
			HTMLInputElement.prototype,
			"value"
		)?.set?.call(input, value)
		// Real typing leaves the caret at the end; the suggestion popup reads it.
		input.setSelectionRange(value.length, value.length)
		void input.dispatchEvent(new Event("input", { bubbles: true }))
	})
}

// Suggestion-popup fixtures: loaded list entries (ANIMEDES-212) whose tags and
// staff feed the tag:/staff: value suggestions.
const ENTRIES: readonly MatchableMedia[] = [
	{
		title: { userPreferred: "Code Geass" },
		tags: [{ name: "ACTION" }, { name: "COMEDY" }, { name: "SCHOOL" }],
		staff: [{ name: { userPreferred: "Hitoshi Okazaki" } }],
	},
	{
		title: { userPreferred: "Death Note" },
		tags: [{ name: "ACTION" }, { name: "DRAMA" }, { name: "THRILLER" }],
		staff: [{ name: { userPreferred: "Takeshi Obata" } }],
	},
	{
		title: { userPreferred: "Azumanga Daioh" },
		tags: [{ name: "CHIBI" }, { name: "COMEDY" }, { name: "SCHOOL" }],
		staff: [],
	},
]

function mountFormWithEntries(
	entries: readonly MatchableMedia[]
): HTMLDivElement {
	const div = document.createElement("div")
	host = div
	document.body.append(div)
	act(() => {
		root = createRoot(div)
		root.render(
			createElement(
				createRoutesStub([
					{
						path: "/",
						Component: () => createElement(ListSearchForm, { entries }),
					},
				]),
				{ initialEntries: ["/"] }
			)
		)
	})
	return div
}

function listbox(div: HTMLDivElement): Element | null {
	return div.querySelector('[role="listbox"]')
}

function listboxLabels(div: HTMLDivElement): string[] {
	const popup = listbox(div)
	if (popup == null) return []
	return [...popup.querySelectorAll('[role="option"]')].map(
		(el) => el.textContent ?? ""
	)
}

function clickSuggestion(div: HTMLDivElement, index: number) {
	const item = listbox(div)?.querySelectorAll('[role="option"]')[index]
	if (item == null) {
		throw new Error(`Suggestion item ${index} not found`)
	}
	act(() => {
		void item.dispatchEvent(
			new MouseEvent("click", { bubbles: true, cancelable: true })
		)
	})
}

void describe("swallowAbort", () => {
	it("swallows a DOMException AbortError from a superseded navigation", async () => {
		// The expected rejection when a second change lands before the first
		// `replace` navigation settles (ANIMEDES-232).
		await expect(
			swallowAbort(
				Promise.reject(
					new DOMException("The operation was aborted.", "AbortError")
				)
			)
		).resolves.toBeUndefined()
	})

	it("rethrows other rejections", async () => {
		// A DOMException that is not an abort is a real failure.
		await expect(
			swallowAbort(
				Promise.reject(new DOMException("Not found.", "NotFoundError"))
			)
		).rejects.toMatchObject({ name: "NotFoundError" })

		// So is a plain error, even one merely named like an abort: only a
		// DOMException AbortError is swallowed.
		const namedAbort = new Error("The operation was aborted.")
		namedAbort.name = "AbortError"
		await expect(swallowAbort(Promise.reject(namedAbort))).rejects.toBe(
			namedAbort
		)
	})

	it("passes a resolved submit through", async () => {
		await expect(swallowAbort(Promise.resolve())).resolves.toBeUndefined()
	})
})

void describe("ListSearchForm on a selected tab", () => {
	it("keeps the selected tab in the pathname when the query changes", () => {
		const input = renderAt("/user/Hoodboi/mangalist/Reading")
		expect(seen).toEqual({
			pathname: "/user/Hoodboi/mangalist/Reading",
			search: "",
		})

		type(input, "naruto")

		expect(seen).toEqual({
			pathname: "/user/Hoodboi/mangalist/Reading",
			search: "?q=naruto",
		})
	})

	it("submits to the pending tab's path while a tab navigation is in flight", async () => {
		const div = mountAt("/user/Hoodboi/mangalist/Reading", PendingStub)
		// The initial loader resolves on a microtask; flush until the route renders.
		await act(async () => {
			await Promise.resolve()
		})
		const input = searchInput(div)
		const tab = div.querySelector("a")
		if (tab == null) {
			throw new Error("Tab link not found")
		}

		expect(seen).toEqual({
			pathname: "/user/Hoodboi/mangalist/Reading",
			search: "",
		})

		// Switching the tab starts a navigation whose loader never resolves.
		act(() => {
			void tab.dispatchEvent(
				new MouseEvent("click", { bubbles: true, cancelable: true })
			)
		})

		// Still committed on the old tab while the switch is pending.
		expect(seen).toEqual({
			pathname: "/user/Hoodboi/mangalist/Reading",
			search: "",
		})

		type(input, "naruto")

		// Let the search submit's loader resolve and the navigation commit.
		await act(async () => {
			await Promise.resolve()
		})

		// The search lands on the tab the user was heading to, not the old one.
		expect(seen).toEqual({
			pathname: "/user/Hoodboi/mangalist/Watching",
			search: "?q=naruto",
		})
	})
})

void describe("ListSearchForm suggestion popup", () => {
	it("shows no popup before the user types", () => {
		const div = mountFormWithEntries(ENTRIES)
		expect(listbox(div)).toBeNull()
	})

	it("offers alphabetized tag values for a prefix, stable as it grows", () => {
		const div = mountFormWithEntries(ENTRIES)
		const input = searchInput(div)

		type(input, "tag:C")
		expect(listboxLabels(div)).toEqual(["CHIBI", "COMEDY"])

		// ANIMEDES-215: ordering is stable as the prefix grows.
		type(input, "tag:CO")
		expect(listboxLabels(div)).toEqual(["COMEDY"])
	})

	it("hides the popup when a tag prefix has no matches", () => {
		const div = mountFormWithEntries(ENTRIES)
		const input = searchInput(div)

		type(input, "tag:C")
		expect(listboxLabels(div)).toEqual(["CHIBI", "COMEDY"])

		// ANIMEDES-216: no "no matching values" row — the popup hides entirely.
		type(input, "tag:ZZZ")
		expect(listbox(div)).toBeNull()
	})

	it("inserts the selected value in place and keeps the popup open through negation", () => {
		const div = mountFormWithEntries(ENTRIES)
		const input = searchInput(div)

		type(input, "tag:COM")
		clickSuggestion(div, 0)
		// Selection inserts the quoted form in place (ANIMEDES-214 Q3/Q4).
		expect(input.value).toBe('tag:"COMEDY"')
		// ANIMEDES-216: the popup stays open; the context recomputes to the
		// negation offer.
		expect(listboxLabels(div)).toEqual(['-tag:"COMEDY"'])

		clickSuggestion(div, 0)
		expect(input.value).toBe('-tag:"COMEDY"')
		expect(listboxLabels(div)).toEqual(['tag:"COMEDY"'])

		clickSuggestion(div, 0)
		expect(input.value).toBe('tag:"COMEDY"')
	})

	it("offers the keys for a bare term and qualifies the typed text", () => {
		const div = mountFormWithEntries(ENTRIES)
		const input = searchInput(div)

		type(input, "c")
		expect(listboxLabels(div)).toEqual(["title:", "tag:", "staff:"])

		// Picking a key inserts it at the bare term's start, keeping the typed
		// text as the value — and the popup then offers that key's values.
		clickSuggestion(div, 1)
		expect(input.value).toBe("tag:c")
		expect(listboxLabels(div)).toEqual(["CHIBI", "COMEDY"])
	})

	it("offers title qualification for a bare unclosed quote", () => {
		const div = mountFormWithEntries(ENTRIES)
		const input = searchInput(div)

		type(input, '"foo')
		expect(listboxLabels(div)).toEqual(['title:"foo"'])

		clickSuggestion(div, 0)
		expect(input.value).toBe('title:"foo"')
		// The qualified, closed term now offers its negation.
		expect(listboxLabels(div)).toEqual(['-title:"foo"'])
	})
})
