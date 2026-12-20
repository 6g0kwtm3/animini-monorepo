import { Icon } from "@animedes/components/Button"
import { classes } from "@animedes/components/classes"
import { useMemo, useState, type ComponentProps, type ReactNode } from "react"
import { m } from "~/lib/paraglide"
import MaterialSymbolsClose from "~icons/material-symbols/close"
import MaterialSymbolsSearch from "~icons/material-symbols/search"

import {
	ListSearchContext,
	useListSearch,
	type ListSearchStore,
} from "./list-search"

export function ListSearchProvider(props: { children: ReactNode }): ReactNode {
	const [query, setQuery] = useState("")
	const [jumpSignal, setJumpSignal] = useState(0)

	const store = useMemo(
		(): ListSearchStore => ({
			jumpSignal,
			jumpToFirstMatch: () => {
				setJumpSignal((signal) => signal + 1)
			},
			query,
			setQuery,
		}),
		[jumpSignal, query]
	)

	return <ListSearchContext value={store}>{props.children}</ListSearchContext>
}

export function ListSearchInput({
	className,
	...props
}: ComponentProps<"input">): ReactNode {
	const { jumpToFirstMatch, query, setQuery } = useListSearch()

	return (
		<div className={classes("relative flex items-center", className)}>
			<MaterialSymbolsSearch className="text-on-surface-variant pointer-events-none absolute ms-3 size-5" />
			<input
				{...props}
				type="search"
				value={query}
				onChange={(event) => {
					setQuery(event.currentTarget.value)
				}}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						event.preventDefault()
						setQuery("")
						return
					}
					if (event.key === "Enter" && query !== "") {
						event.preventDefault()
						jumpToFirstMatch()
					}
				}}
				aria-label={m.list_search()}
				placeholder={m.list_search()}
				className="text-body-md text-on-surface placeholder:text-on-surface-variant bg-surface-container-high h-10 min-w-0 flex-1 rounded-full ps-10 pe-9 outline-hidden"
			/>
			{query === "" ? null : (
				<Icon
					className="absolute end-0"
					label={{ kind: "ariakit-tooltip", value: m.clear_search() }}
					onClick={() => {
						setQuery("")
					}}
				>
					<MaterialSymbolsClose />
				</Icon>
			)}
		</div>
	)
}
