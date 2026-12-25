import type { ShouldRevalidateFunctionArgs } from "react-router"

/**
 * Route-module `shouldRevalidate` for the media-list routes.
 *
 * The list search (`q`) is applied client-side — `UserListSelected` filters
 * the already-loaded entries with it — so a navigation that changes only `q`
 * must not re-run the route loaders (ANIMEDES-205). Every other change keeps
 * React Router's default answer.
 */
export function shouldRevalidateListSearch({
	currentUrl,
	nextUrl,
	defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs): boolean {
	if (
		currentUrl.pathname === nextUrl.pathname
		&& onlyQChanged(currentUrl.search, nextUrl.search)
	) {
		return false
	}

	return defaultShouldRevalidate
}

function onlyQChanged(currentSearch: string, nextSearch: string): boolean {
	const current = new URLSearchParams(currentSearch)
	const next = new URLSearchParams(nextSearch)

	const currentQ = current.getAll("q").join("\u0000")
	const nextQ = next.getAll("q").join("\u0000")
	current.delete("q")
	next.delete("q")

	if (currentQ === nextQ) {
		return false
	}

	const sortedEntries = (params: URLSearchParams): string =>
		[...params.entries()]
			.map(([key, value]) => `${key}\u0000${value}`)
			.sort()
			.join("\u0001")

	return sortedEntries(current) === sortedEntries(next)
}
