// @vitest-environment happy-dom
// Repro for: typing in "Search list" on /user/:userName/:typelist/:selected
// navigates away from the selected tab, dropping it from the pathname.
import { act, createElement, useEffect } from "react"
import { createRoot } from "react-dom/client"
import { Outlet, createRoutesStub, useLocation } from "react-router"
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

let root: null | ReturnType<typeof createRoot> = null
let host: HTMLDivElement | null = null

afterEach(() => {
	act(() => root?.unmount())
	root = null
	host?.remove()
	host = null
	seen = null
})

function renderAt(entry: string) {
	seen = null
	const div = document.createElement("div")
	host = div
	document.body.append(div)
	act(() => {
		root = createRoot(div)
		root.render(createElement(Stub, { initialEntries: [entry] }))
	})
	const input = div.querySelector<HTMLInputElement>("input[type=search]")
	if (input == null) {
		throw new Error("Search list input not found")
	}
	return input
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
})
