import { Card } from "@animedes/components/Card"
import { LayoutBody, LayoutPane } from "@animedes/components/Layout"
import { List } from "@animedes/components/List"
import ReactRelay from "react-relay"
import { type ClientLoaderFunctionArgs } from "react-router"
import { client_get_client } from "../../lib/client"
import { SearchItem } from "../../lib/search/SearchItem"

import type { Route } from "./+types/route"
import type { ReactNode } from "react"
import type { routeNavSearchQuery } from "../../gql/routeNavSearchQuery.graphql"
const { graphql } = ReactRelay

export const clientLoader = async (args: ClientLoaderFunctionArgs) => {
	const client = client_get_client()
	const { searchParams } = new URL(args.request.url)

	const data = await client.query<routeNavSearchQuery>(
		graphql`
			query routeNavSearchQuery(
				$q: String
				$sort: [MediaSort] = [POPULARITY_DESC, SCORE_DESC]
			) @raw_response_type @throwOnFieldError {
				page: Page(perPage: 10) {
					media(search: $q, sort: $sort) {
						id
						...SearchItem_media @alias
					}
				}
			}
		`,
		{ q: searchParams.get("q") }
	)
	return data
}

export default function Page({ loaderData }: Route.ComponentProps): ReactNode {
	const data = loaderData

	return (
		<LayoutBody>
			<LayoutPane>
				<Card variant="elevated" className="max-sm:contents">
					<div className="-mx-4">
						<List>
							{data?.page?.media
								?.filter((el) => el != null)
								.map((media, i, arr) => (
									<SearchItem
										media={media.SearchItem_media}
										key={media.id}
										data-key={media.id}
										first={i === 0}
										last={i === arr.length - 1}
									/>
								))}
						</List>
					</div>
				</Card>
			</LayoutPane>
		</LayoutBody>
	)
}
