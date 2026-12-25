import { classes } from "@animedes/components/classes"
import { Form, useLocation, useNavigation, useSubmit } from "react-router"
import { m } from "~/lib/paraglide"
import MaterialSymbolsSearch from "~icons/material-symbols/search"

import type { ComponentProps, ReactNode } from "react"

export function ListSearchForm({
	className,
	...props
}: ComponentProps<"input">): ReactNode {
	const location = useLocation()
	const navigation = useNavigation()
	const submit = useSubmit()

	// The hidden fields come from the pending navigation when one exists, so
	// submitting the search does not cancel an in-flight sort/filter change
	// or drop its params from the URL.
	const source =
		navigation.location?.pathname === location.pathname
			? navigation.location
			: location
	const searchParams = new URLSearchParams(source.search)

	const query = searchParams.get("q") ?? ""

	return (
		<Form
			method="get"
			// Without an action the form resolves to the :typelist route's path,
			// dropping a selected tab owned by the :selected? child route. A
			// pending navigation's pathname owns the tab the user is heading
			// to, so submitting there keeps the tab switch instead of
			// superseding it back to the committed tab.
			action={navigation.location?.pathname ?? location.pathname}
			onChange={(event) => {
				void submit(event.currentTarget, { replace: true })
			}}
			className={classes("relative flex items-center", className)}
		>
			{[...searchParams.entries()]
				.filter(([key]) => key !== "q")
				.map(([key, value], index) => (
					<input
						key={`${index}:${key}`}
						data-key={`${index}:${key}`}
						type="hidden"
						name={key}
						value={value}
					/>
				))}
			<MaterialSymbolsSearch className="text-on-surface-variant pointer-events-none absolute ms-3 size-5" />
			<input
				{...props}
				type="search"
				name="q"
				defaultValue={query}
				aria-label={m.list_search()}
				placeholder={m.list_search()}
				className="text-body-md text-on-surface placeholder:text-on-surface-variant bg-surface-container-high h-10 min-w-0 flex-1 rounded-full ps-10 pe-3 outline-hidden"
			/>
		</Form>
	)
}
