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

	const currentQ = current.getAll("q")
	const nextQ = next.getAll("q")
	current.delete("q")
	next.delete("q")

	if (JSON.stringify(currentQ) === JSON.stringify(nextQ)) {
		return false
	}

	// Compare the remaining entries as structured tuples, in their original
	// order: repeated parameters carry meaning (e.g. reordering the duplicate
	// sort params changes which sort mode the list loads with), and URL
	// values may contain any character, so joining them with unescaped
	// delimiters could make distinct parameters compare equal.
	return (
		JSON.stringify([...current.entries()])
		=== JSON.stringify([...next.entries()])
	)
}
