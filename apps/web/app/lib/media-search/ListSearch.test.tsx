// @vitest-environment happy-dom
// Repro for: typing in "Search list" on /user/:userName/:typelist/:selected
// navigates away from the selected tab, dropping it from the pathname.
import { act, createElement, useEffect } from "react"
import { createRoot } from "react-dom/client"
import { Link, Outlet, createRoutesStub, useLocation } from "react-router"
import { afterEach, describe, expect, it } from "vitest"

import { ListSearchForm } from "./ListSearch"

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
		void input.dispatchEvent(new Event("input", { bubbles: true }))
	})
}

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
