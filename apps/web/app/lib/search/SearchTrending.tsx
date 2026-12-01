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
import type { SearchTrending_query$key } from "~/gql/SearchTrending_query.graphql"
const { graphql } = ReactRelay

export function SearchTrending(props: {
	query: SearchTrending_query$key
}): ReactNode {
	const data = useFragment(
		graphql`
			fragment SearchTrending_query on Query @throwOnFieldError {
				trending: Page(perPage: 10) {
					media(sort: [TRENDING_DESC]) {
						id
						...SearchItem_media @alias
					}
				}
			}
		`,
		props.query
	)

	return data.trending?.media && data.trending.media.length !== 0 ? (
		<SearchViewBodyGroup>
			<Ariakit.ComboboxGroupLabel render={<Subheader lines={"one"} />}>
				Trending
			</Ariakit.ComboboxGroupLabel>

			<List
				render={<div />}
				lines={"one"}
				style={precompileStyles({ marginTop: "-.5rem" })}
			>
				{data.trending.media
					.filter((el) => el != null)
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
