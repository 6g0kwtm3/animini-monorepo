import { List, Subheader } from "@animedes/components/List"
import {
	SearchViewBodyGroup,
	SearchViewItem,
} from "@animedes/components/SearchView"
// @boundaries-ignore source-exported private packages
import { precompileStyles } from "@anitrove/unstyled"
import * as Ariakit from "@ariakit/react"
import ReactRelay from "react-relay"

import { useFragment } from "../Network"
import { SearchItem } from "./SearchItem"

import type { ReactNode } from "react"
import type { SearchRecentMedia_query$key } from "~/gql/SearchRecentMedia_query.graphql"
const { graphql } = ReactRelay

export function SearchRecentMedia(props: {
	query: SearchRecentMedia_query$key
	recentMediaIds: ReadonlySet<number>
}): ReactNode {
	const data = useFragment(
		graphql`
			fragment SearchRecentMedia_query on Query @throwOnFieldError {
				recentMedia: Page {
					media(id_in: $recentMediaIds) {
						id
						...SearchItem_media @alias
					}
				}
			}
		`,
		props.query
	)

	const order = new Map(props.recentMediaIds.values().map((id, i) => [id, i]))

	return data.recentMedia?.media && data.recentMedia.media.length !== 0 ? (
		<SearchViewBodyGroup>
			<Ariakit.ComboboxGroupLabel render={<Subheader lines={"one"} />}>
				Recent
			</Ariakit.ComboboxGroupLabel>

			<List
				render={<div />}
				lines={"one"}
				style={precompileStyles({ marginTop: "-.5rem" })}
			>
				{data.recentMedia.media
					.filter((el) => el != null)
					.toSorted(
						(a, b) =>
							(order.get(Number(a.id)) ?? -1) - (order.get(Number(b.id)) ?? -1)
					)
					.map((media, i, arr) => (
						<SearchViewItem
							key={media.id}
							data-key={media.id}
							render={
								<SearchItem
									first={i === 0}
									last={i === arr.length - 1}
									media={media.SearchItem_media}
								/>
							}
						/>
					))}
			</List>
		</SearchViewBodyGroup>
	) : null
}
