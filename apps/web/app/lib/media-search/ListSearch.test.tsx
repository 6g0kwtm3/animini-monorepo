// @vitest-environment happy-dom
// Repro for: typing in "Search list" on /user/:userName/:typelist/:selected
// navigates away from the selected tab, dropping it from the pathname.
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { Outlet, createRoutesStub, useLocation } from "react-router"
import { afterEach, describe, expect, it } from "vitest"

import { ListSearchForm } from "./ListSearch"

type Seen = { pathname: string; search: string }

let seen: Seen | null = null

function Probe() {
	const location = useLocation()
	seen = { pathname: location.pathname, search: location.search }
	return null
}

function TypelistRoute() {
	// Mirrors apps/web/app/routes/UserList/route.tsx: the search form lives in
	// the :typelist route's Actions, above the :selected? child route.
	return createElement(
		"div",
		null,
		createElement(ListSearchForm),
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

let root: ReturnType<typeof createRoot> | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
	act(() => root?.unmount())
	root = null
	host?.remove()
	host = null
	seen = null
})

async function renderAt(entry: string) {
	seen = null
	host = document.createElement("div")
	document.body.append(host)
	act(() => {
		root = createRoot(host)
		root.render(createElement(Stub, { initialEntries: [entry] }))
	})
	const input = host.querySelector<HTMLInputElement>("input[type=search]")
	if (input == null) {
		throw new Error("Search list input not found")
	}
	return input
}

async function type(input: HTMLInputElement, value: string) {
	const setValue = Object.getOwnPropertyDescriptor(
		HTMLInputElement.prototype,
		"value"
	)!.set!
	act(() => {
		setValue.call(input, value)
		input.dispatchEvent(new Event("input", { bubbles: true }))
	})
}

describe("ListSearchForm on a selected tab", () => {
	it("keeps the selected tab in the pathname when the query changes", async () => {
		const input = await renderAt("/user/Hoodboi/mangalist/Reading")
		expect(seen).toEqual({
			pathname: "/user/Hoodboi/mangalist/Reading",
			search: "",
		})

		await type(input, "naruto")

		expect(seen).toEqual({
			pathname: "/user/Hoodboi/mangalist/Reading",
			search: "?q=naruto",
		})
	})
})
