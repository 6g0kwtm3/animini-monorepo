import { createContext, use } from "react"

export interface ListSearchStore {
	jumpSignal: number
	jumpToFirstMatch: () => void
	query: string
	setQuery: (query: string) => void
}

export const ListSearchContext = createContext<ListSearchStore | null>(null)
ListSearchContext.displayName = "ListSearchContext"

export function useListSearch(): ListSearchStore {
	const store = use(ListSearchContext)
	if (store == null) {
		throw new Error("useListSearch must be used inside ListSearchProvider")
	}
	return store
}
