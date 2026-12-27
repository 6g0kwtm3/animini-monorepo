/**
 * Suggestion source for the list-search popup: the loaded list entries.
 *
 * ANIMEDES-212 settled the source — suggestions come from the list entries
 * the :selected? route already loaded: no new endpoints, and every suggested
 * value is one that can actually match in this list. The search form lives in
 * the :typelist route's layout, above the :selected? child, so it reaches the
 * child's preloaded query through the route matches: {@link
 * useListSearchEntriesQuery} finds the :selected? loader data, and {@link
 * ListSearchEntriesBoundary} collects the matchable media (entry media and
 * their relations — the same rows the matcher sees) and hands them to the
 * form. The row mapping (`toMatchable`) stays colocated with its fragment in
 * the :selected? route — the relay colocation lint keeps the fragment's
 * reads next to its query — and the flattening lives in
 * ./collectMatchableMedia, which imports it from there.
 */

import { useMemo } from "react"
import { useMatches } from "react-router"
import { usePreloadedQuery } from "~/lib/Network"

import { collectMatchableMedia } from "./collectMatchableMedia"

import type { MatchableMedia } from "./query"
import type { ReactNode } from "react"
import type { routeNavUserListEntriesQuery } from "~/gql/routeNavUserListEntriesQuery.graphql"
import type { NodeAndQueryFragment } from "~/lib/Network"

const SELECTED_ROUTE_ID = "routes/UserListSelected/route"

interface SelectedLoaderData {
	query: {
		selectedList: NodeAndQueryFragment<routeNavUserListEntriesQuery> | undefined
	}
}

function isSelectedLoaderData(value: unknown): value is SelectedLoaderData {
	if (typeof value !== "object" || value == null) return false
	if (!("query" in value)) return false
	const query: unknown = value.query
	if (typeof query !== "object" || query == null) return false
	return "selectedList" in query
}

/**
 * The :selected? route's preloaded list query, when the current route matches
 * include it (the form is rendered by the parent :typelist layout, so the
 * child's loader data arrives through {@link useMatches}).
 */
function useListSearchEntriesQuery():
	| NodeAndQueryFragment<routeNavUserListEntriesQuery>
	| undefined {
	const matches = useMatches()
	const match = matches.find((m) => m.id === SELECTED_ROUTE_ID)
	const loaderData: unknown = match?.loaderData
	return isSelectedLoaderData(loaderData)
		? loaderData.query.selectedList
		: undefined
}

/**
 * Bridges the :selected? route's preloaded query to the form: renders
 * `children(entries)` with the loaded matchable media, or with an empty list
 * when no :selected? loader data is in the matches (e.g. the form rendered
 * outside a selected tab). The preloaded query is read in a child component so
 * the hook stays unconditional.
 */
export function ListSearchEntriesBoundary({
	children,
}: {
	children: (entries: readonly MatchableMedia[]) => ReactNode
}): ReactNode {
	const query = useListSearchEntriesQuery()
	if (query == null) return <>{children([])}</>
	return (
		<ListSearchEntriesBoundaryLoaded query={query}>
			{children}
		</ListSearchEntriesBoundaryLoaded>
	)
}

function ListSearchEntriesBoundaryLoaded({
	query,
	children,
}: {
	children: (entries: readonly MatchableMedia[]) => ReactNode
	query: NodeAndQueryFragment<routeNavUserListEntriesQuery>
}): ReactNode {
	const data = usePreloadedQuery(query)
	const entries = useMemo(() => collectMatchableMedia(data), [data])
	return <>{children(entries)}</>
}
