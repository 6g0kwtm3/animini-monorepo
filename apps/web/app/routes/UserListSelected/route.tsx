import { BreadcrumbItem } from "@animedes/components/Breadcrumb"
import { Card } from "@animedes/components/Card"
import { List } from "@animedes/components/List"
import { numberToString } from "@animedes/components/numberToString"
// import {} from 'glob'
import { Loading, Skeleton } from "@animedes/components/Skeleton"
import { ExtraOutlet, ExtraOutlets } from "@animedes/extra-outlet"
import { stable, type Stable } from "@animedes/react-stable"
import { precompileStyles } from "@animedes/unstyled"
import * as Ariakit from "@ariakit/react"
import { captureException } from "@sentry/react-router"
import { Suspense, useMemo, useState } from "react"
import ReactRelay, { readInlineData } from "react-relay"
import {
	Outlet,
	isRouteErrorResponse,
	useRouteError,
	useSearchParams,
	type ClientActionFunction,
	type ClientLoaderFunctionArgs,
} from "react-router"
import { type routeNavUserListEntriesQuery } from "~/gql/routeNavUserListEntriesQuery.graphql"
import { client_get_client } from "~/lib/client"
import { AddToList } from "~/lib/entry/AddToList"
import { MediaListItem } from "~/lib/entry/MediaListItem"
import { ProgressIncrement } from "~/lib/entry/Progress"
import { increment } from "~/lib/entry/progress/ProgressIncrement"
import { SyncMedia } from "~/lib/entry/SyncMedia"
import { matchesGroup, parseQuery } from "~/lib/media-search/query"
import { loadQuery, usePreloadedQuery } from "~/lib/Network"
import { m } from "~/lib/paraglide"
import {
	recommendationMode,
	sortByAuthorAffinity,
	sortByRelatedEntries,
	type RecommendationMode,
	type StaffEdge,
} from "~/lib/recommendationSort"
import { shouldRevalidateListSearch } from "~/lib/searchRevalidation"
import { useWindowVirtualizer } from "~/lib/use-window-virtualizer"

import { Params, SetStatusFormData } from "./schema"

import type { Route } from "./+types/route"
import type { AnitomyResult } from "anitomy"
import type { ComponentRef, ReactNode } from "react"
import type { AddToList_media$key } from "~/gql/AddToList_media.graphql"
import type { AddToList_originalEntry$key } from "~/gql/AddToList_originalEntry.graphql"
import type { MediaListItem_media$key } from "~/gql/MediaListItem_media.graphql"
import type { MediaListSearch_media$key } from "~/gql/MediaListSearch_media.graphql"
import type { routeUserSetStatusMutation } from "~/gql/routeUserSetStatusMutation.graphql"
import type { MatchableMedia, ParsedTerm } from "~/lib/media-search/query"

const { graphql } = ReactRelay

const MediaListSearch_media = graphql`
	fragment MediaListSearch_media on Media @inline @throwOnFieldError {
		title {
			userPreferred
			native
			english
			romaji
		}
		synonyms
		tags {
			name
		}
		# perPage: 2 caps staff matching to two credits. sort: [RELEVANCE, ID]
		# makes these arguments byte-identical to the recommendation staff
		# selection in the query below, so the alias — not the arguments — is
		# what separates the two store keys. If Relay ever normalizes them
		# into one, recommendation staff data leaks into the matcher.
		matchStaff: staff(perPage: 2, sort: [RELEVANCE, ID]) @catch(to: NULL) {
			edges {
				node {
					name {
						userPreferred
						full
						native
					}
				}
			}
		}
	}
`

const NavUserListEntriesQuery = graphql`
	query routeNavUserListEntriesQuery(
		$userName: String!
		$type: MediaType!
		$withRecommendations: Boolean!
	) @raw_response_type @throwOnFieldError {
		MediaListCollection(userName: $userName, type: $type)
			@required(action: LOG) {
			lists {
				name
				entries {
					id
					status
					media @required(action: LOG) {
						id
						relations {
							edges {
								id
								relationType(version: 3)
								node {
									id
									...MediaListSearch_media @alias
									...MediaListItem_media @alias
									...AddToList_media @alias
								}
							}
						}
						staff(page: 1, perPage: 2, sort: [RELEVANCE, ID])
							@include(if: $withRecommendations) {
							edges {
								role
								node {
									id
								}
							}
						}
						...MediaListSearch_media @alias
						...MediaListItem_media @alias
						...AddToList_media @alias
					}
					...MediaListItem_entry @alias
					...SyncMedia_entry_plural
					...SyncMedia_source @alias
					...ProgressIncrement_entry @alias
					...AddToList_originalEntry @alias
				}
			}
			...SyncMedia_mediaListCollection @alias
			...AddToList_mediaListCollection @alias
		}
		...ProgressIncrement_query @alias
	}
`

/**
 * Recommendation data rides along with the list query, gated on
 * `$withRecommendations`: AniList skips the staff/favourites selections
 * entirely when the variable is false, so a plain list load never pays for
 * them and the variables stay one cache key per sort mode.
 */
function fetchSelectedList(args: ClientLoaderFunctionArgs) {
	const params = Params.assert(args.params)
	const searchParams = new URL(args.request.url).searchParams
	const withRecommendations =
		recommendationMode(searchParams.get("sort")) != null

	const selectedList = args.context.get(
		loadQuery
	)<routeNavUserListEntriesQuery>(NavUserListEntriesQuery, {
		userName: params.userName,
		type: ({ animelist: "ANIME", mangalist: "MANGA" } as const)[
			params.typelist
		],
		withRecommendations,
	})

	return { selectedList, params }
}

export const clientLoader = (args: ClientLoaderFunctionArgs) => {
	const params = Params.assert(args.params)
	return {
		Library: Promise.resolve<
			Record<string, [AnitomyResult, ...AnitomyResult[]]>
		>({}),
		query: fetchSelectedList(args),
		params,
	}
}

export const shouldRevalidate = shouldRevalidateListSearch

const UserSetStatus = graphql`
	mutation routeUserSetStatusMutation($mediaId: Int!, $status: MediaListStatus!)
	@raw_response_type {
		SaveMediaListEntry(mediaId: $mediaId, status: $status) {
			id
			progress
		}
	}
`

async function setStatus(formData: FormData) {
	const variables = SetStatusFormData.assert(Object.fromEntries(formData))

	const client = client_get_client()
	const data = await client.mutation<routeUserSetStatusMutation>({
		mutation: UserSetStatus,
		variables: variables,
		updater: (store) => {
			store.invalidateStore()
			// const ref = store.get(`Media:${variables.mediaId}`)
			// if (ref != null) ref.invalidateRecord()
		},
	})

	if (!data.SaveMediaListEntry) {
		throw new Error("Failed to set status")
	}

	return { SaveMediaListEntry: data.SaveMediaListEntry }
}

export const clientAction = (async (args) => {
	const formData = await args.request.formData()
	const intent = formData.get("intent")
	if (typeof intent !== "string") {
		throw Response.json(`Unknown intent type: "${typeof intent}"`, {
			status: 400,
		})
	}
	if (intent === "increment") {
		return increment(formData)
	}
	if (intent === "set_status") {
		return setStatus(formData)
	}

	throw Response.json(`Unknown intent: "${intent}"`, { status: 400 })
}) satisfies ClientActionFunction

function Title({ params }: Route.ComponentProps): ReactNode {
	return (
		<>
			{params.selected ? (
				<BreadcrumbItem href=".">{params.selected}</BreadcrumbItem>
			) : null}
			<ExtraOutlet id="title" />
		</>
	)
}

export default function Page(props: Route.ComponentProps): ReactNode {
	const { params } = props

	const composite = Ariakit.useCompositeStore({})
	return (
		<ExtraOutlets title={<Title {...props} />}>
			{params.userName ? (
				<title>
					{params.typelist === "animelist"
						? `${params.userName}'s anime list`
						: `${params.userName}'s manga list`}
				</title>
			) : null}

			<div className="">
				<Ariakit.CompositeProvider store={composite}>
					<Suspense fallback={<Loading>Loading&hellip;</Loading>}>
						<AwaitList {...props}></AwaitList>
					</Suspense>
				</Ariakit.CompositeProvider>
			</div>
			<Outlet />
		</ExtraOutlets>
	)
}

type ListData = ReturnType<
	typeof usePreloadedQuery<routeNavUserListEntriesQuery>
>
function AwaitList(props: Route.ComponentProps) {
	const [searchParams] = useSearchParams()

	const data = usePreloadedQuery(props.loaderData.query.selectedList)

	const mode = recommendationMode(searchParams.get("sort"))
	const q = searchParams.get("q") ?? ""
	// Memoized identity is intentional: `parseQuery(q)` is render-local (it
	// depends on `q`), but `ListBody`'s `terms` prop contract requires
	// `Stable<ParsedTerm[]>`; the disable keeps the decision visible in review.
	// eslint-disable-next-line eslint-plugin-react-stable/require-top-level-argument
	const terms = stable(useMemo(() => parseQuery(q), [q]))

	return (
		<ListBody
			params={props.params}
			loaderData={props.loaderData}
			data={data}
			mode={mode}
			terms={terms}
		/>
	)
}

function ListBody({
	params,
	loaderData,
	data,
	mode,
	terms,
}: {
	data: ListData
	loaderData: Route.ComponentProps["loaderData"]
	mode: null | RecommendationMode
	params: Route.ComponentProps["params"]
	terms: Stable<ParsedTerm[]>
}) {
	const {
		allEntries,
		matchedCount,
		mediaList,
		output,
		totalCount,
		estimateSize,
	} = useMemo(() => {
		const allEntries = new Map(
			data?.MediaListCollection.lists?.flatMap(
				(list) =>
					list?.entries?.flatMap((entry) =>
						entry?.media.id ? [[Number(entry.media.id), entry]] : []
					) ?? []
			)
		)

		const mediaList = new Map<number, MediaListMapEntry>()

		const selectedList =
			params.selected !== undefined
				? data?.MediaListCollection.lists?.filter(
						(list) => list?.name === params.selected
					)
				: data?.MediaListCollection.lists

		const selectedIds = new Set(
			selectedList?.flatMap((list) =>
				list?.entries?.map((entry) => Number(entry?.media.id))
			) ?? []
		)

		for (const entry of data?.MediaListCollection.lists?.flatMap(
			(list) => list?.entries
		) ?? []) {
			if (entry?.media == null) {
				continue
			}

			const compilation = entry.media.relations?.edges?.find((edge) => {
				if (edge?.relationType === "COMPILATION") {
					return true
				}
			})

			if (compilation?.node == null) {
				mergeMapEntries(mediaList, Number(entry.media.id), {
					media: entry.media,
					originalEntry: entry.AddToList_originalEntry,
					relations: new Map(
						entry.media.relations?.edges?.flatMap((edge) =>
							edge?.relationType === "CONTAINS" && edge.node?.id
								? [[Number(edge.node.id), edge.node]]
								: []
						)
					),
				})
				continue
			}

			mergeMapEntries(mediaList, Number(compilation.node.id), {
				media: compilation.node,
				originalEntry: entry.AddToList_originalEntry,
				relations: new Map([[Number(entry.media.id), entry.media]]),
			})
		}

		const entries = mediaList
			.entries()
			.filter(([id]) => selectedIds.has(id))
			.toArray()

		const matched = entries.filter(([, { media, relations }]) =>
			matchesGroup([media, ...relations.values()].map(toMatchable), terms)
		)

		const output = matched.flatMap(
			([id, { media, relations, originalEntry }]) => {
				return [
					{
						type: "MediaListItem",
						id,
						media,
						relations,
						originalEntry,
					} as const,
					...relations
						.entries()
						.map(([id, node]) => {
							return {
								type: "Relation",
								id,
								media,
								relations,
								originalEntry,
								node,
							} as const
						})
						.toArray(),
				]
			}
		)

		// Compilation rows carry the merged media id, which may not be a list
		// entry itself; the recommendation signal then comes from one of its
		// parts.
		const entryForRow = (row: {
			id: number
			relations: Map<number, unknown>
		}) => {
			const direct = allEntries.get(row.id)
			if (direct) {
				return direct
			}
			for (const partId of row.relations.keys()) {
				const part = allEntries.get(partId)
				if (part) {
					return part
				}
			}
			return undefined
		}

		const grouped: (typeof output)[] = []
		for (const row of output) {
			if (row.type === "MediaListItem") {
				void grouped.push([row])
			} else if (grouped.length !== 0) {
				void grouped[grouped.length - 1]?.push(row)
			}
		}

		const relationTargetIds = (
			entry: ReturnType<typeof entryForRow>
		): number[] => {
			const mediaId = Number(entry?.media.id ?? 0)
			return (entry?.media.relations?.edges ?? []).flatMap((edge) =>
				edge?.node?.id != null && Number(edge.node.id) !== mediaId
					? [Number(edge.node.id)]
					: []
			)
		}

		const staffOf = (
			entry: ReturnType<typeof entryForRow>
		): readonly StaffEdge[] =>
			entry?.media.staff?.edges?.flatMap((edge) =>
				edge?.node?.id != null
					? [{ id: Number(edge.node.id), role: edge.role }]
					: []
			) ?? []

		const groupEntryData = grouped.map((group) => {
			const item = group[0]
			const entry =
				item?.type === "MediaListItem" ? entryForRow(item) : undefined
			return {
				group,
				mediaId: Number(entry?.media.id ?? 0),
				status: entry?.status,
				staff: staffOf(entry),
				relatedIds: relationTargetIds(entry),
			}
		})

		const collectionStaff = [...allEntries.values()].map((entry) => ({
			staff: staffOf(entry),
		}))

		const collectionRelated = [...allEntries].map(([mediaId, entry]) => ({
			mediaId,
			status: entry.status,
			relatedIds: relationTargetIds(entry),
		}))

		const finalOutput =
			mode == null
				? output
				: mode === "authors"
					? sortByAuthorAffinity(groupEntryData, collectionStaff).flatMap(
							({ group }) => group
						)
					: sortByRelatedEntries(groupEntryData, collectionRelated).flatMap(
							({ group }) => group
						)

		return {
			allEntries,
			mediaList,
			matchedCount: matched.length,
			output: finalOutput,
			totalCount: entries.length,
			estimateSize: (index: number) => {
				const item = finalOutput[index]
				if (item == null) {
					return 0
				}
				switch (item.type) {
					case "MediaListItem": {
						return 72
					}
					case "Relation": {
						return 70
					}
				}
			},
		}
	}, [data?.MediaListCollection.lists, mode, params.selected, terms])

	const type: "anime" | "manga" = (
		{ animelist: "anime", mangalist: "manga" } as const
	)[loaderData.params.typelist]

	const [ref, setRef] = useState<ComponentRef<"div"> | null>(null)

	const { virtualizer, totalSize, virtualItems } = useWindowVirtualizer({
		count: output.length,
		estimateSize,
		gap: 2,
		scrollMargin: ref?.offsetTop ?? 0,
		overscan: 10,
	})

	if (data == null) {
		return null
	}

	const searching = terms.length !== 0

	return (
		<div ref={setRef} className="">
			{searching ? (
				<p
					className="text-body-sm text-on-surface-variant px-4 py-2"
					aria-live="polite"
				>
					{m.list_search_count({
						matched: numberToString(matchedCount),
						total: numberToString(totalCount),
					})}
				</p>
			) : null}
			<List
				render={<Ariakit.Composite render={<Ariakit.CompositeTypeahead />} />}
				style={precompileStyles({
					containerType: "inline-size",
					height: `${totalSize}px`,
					position: "relative",
				})}
				data-size={mediaList.size}
				lines={"two"}
			>
				{virtualItems.map((virtualItem) => {
					const item = output[virtualItem.index]
					if (item == null) {
						return null
					}
					switch (item.type) {
						case "MediaListItem": {
							const { id, media, relations, originalEntry } = item
							const entry = allEntries.get(id)
							return (
								<div
									style={{
										transform: `translateY(${virtualItem.start - virtualizer.options.scrollMargin}px)`,
									}}
									className="absolute top-0 left-0 w-full"
									ref={virtualizer.measureElement}
									data-index={virtualItem.index}
									key={id}
									data-key={id}
								>
									<MediaListItem
										first={virtualItem.index === 0}
										last={virtualItem.index === output.length - 1}
										key={id}
										data-key={id}
										media={media.MediaListItem_media}
										entry={entry?.MediaListItem_entry}
										type={type}
									>
										<Skeleton>
											{entry ? (
												<div className="flex justify-end">
													{entry.status === "COMPLETED"
														&& (() => {
															const outOfSync = relations
																.keys()
																.filter((mediaId) => {
																	if (
																		allEntries.get(mediaId)?.status
																		!== "COMPLETED"
																	) {
																		return true
																	}
																})
																.toArray()
															return outOfSync.length !== 0 ? (
																<SyncMedia
																	source={entry.SyncMedia_source}
																	targetMediaIds={outOfSync}
																	targetEntries={outOfSync
																		.map((mediaId) => allEntries.get(mediaId))
																		.filter((entry) => entry != null)}
																	mediaListCollection={
																		data.MediaListCollection
																			.SyncMedia_mediaListCollection
																	}
																></SyncMedia>
															) : null
														})()}
													<ProgressIncrement
														entry={entry.ProgressIncrement_entry}
														query={data.ProgressIncrement_query}
													/>
												</div>
											) : (
												<AddToList
													media={media.AddToList_media}
													originalEntry={originalEntry}
													mediaListCollection={
														data.MediaListCollection
															.AddToList_mediaListCollection
													}
												></AddToList>
											)}
										</Skeleton>
									</MediaListItem>
								</div>
							)
						}
						case "Relation": {
							const { id, originalEntry, node } = item
							const entry = allEntries.get(id)
							return (
								<div
									style={{
										transform: `translateY(${virtualItem.start - virtualizer.options.scrollMargin}px)`,
									}}
									className="absolute top-0 left-0 w-full"
									ref={virtualizer.measureElement}
									data-index={virtualItem.index}
									key={id}
									data-key={id}
								>
									<MediaListItem
										first={virtualItem.index === 0}
										last={virtualItem.index === output.length - 1}
										key={id}
										data-key={id}
										media={node.MediaListItem_media}
										entry={entry?.MediaListItem_entry}
										type={type}
										style={precompileStyles({ marginBlockStart: "-.125rem" })}
									>
										<Skeleton>
											{entry ? (
												<ProgressIncrement
													entry={entry.ProgressIncrement_entry}
													query={data.ProgressIncrement_query}
												/>
											) : (
												<AddToList
													media={node.AddToList_media}
													originalEntry={originalEntry}
													mediaListCollection={
														data.MediaListCollection
															.AddToList_mediaListCollection
													}
												></AddToList>
											)}
										</Skeleton>
									</MediaListItem>
								</div>
							)
						}
					}
				})}
			</List>
		</div>
	)
}

export function ErrorBoundary(): ReactNode {
	const error = useRouteError()

	// when true, this is what used to go to `CatchBoundary`
	if (isRouteErrorResponse(error)) {
		return (
			<ExtraOutlets>
				<div>
					<Ariakit.Heading>Oops</Ariakit.Heading>
					<p>Status: {error.status}</p>
					<p>{error.data}</p>
				</div>
			</ExtraOutlets>
		)
	}
	void captureException(error)
	// Don't forget to typecheck with your own logic.
	// Any value can be thrown, not just errors!
	let errorMessage = "Unknown error"
	if (Error.isError(error)) {
		errorMessage = error.message || errorMessage
	}

	return (
		<ExtraOutlets>
			<Card
				variant="elevated"
				className="bg-error-container text-on-error-container m-4"
			>
				<Ariakit.Heading className="text-headline-md text-balance">
					Uh oh ...
				</Ariakit.Heading>
				<p className="text-headline-sm">Something went wrong.</p>
				<pre className="text-body-md overflow-auto">{errorMessage}</pre>
			</Card>
		</ExtraOutlets>
	)
}
interface MatchableMediaNode {
	AddToList_media: AddToList_media$key
	MediaListSearch_media: MediaListSearch_media$key
	MediaListItem_media: MediaListItem_media$key
}

/**
 * The slice of a list-query media node the matcher reads: only the search
 * fragment. `toMatchable` narrows from this, so callers that only need the
 * match set (the suggestion popup's entry collector) don't have to carry
 * the other fragments.
 */
export interface MatchableMediaSearchNode {
	MediaListSearch_media: MediaListSearch_media$key
}

/**
 * Narrows a raw list-query node to what the matcher reads, so the query is not
 * carrying fields this file never touches. Exported for the list-search
 * suggestion popup (~/lib/media-search/collectMatchableMedia), which maps
 * the same rows to suggest tag:/staff: values from — the fragment stays
 * colocated with its query, so the mapping lives here too. The export is
 * a non-component in a component file on purpose: the relay colocation
 * lint requires the fragment's reads to stay next to its query.
 */
// oxlint-disable-next-line react/only-export-components
export function toMatchable(node: MatchableMediaSearchNode): MatchableMedia {
	const { matchStaff, synonyms, tags, title } = readInlineData(
		MediaListSearch_media,
		node.MediaListSearch_media
	)

	return {
		synonyms,
		title:
			title == null
				? null
				: {
						userPreferred: title.userPreferred,
						native: title.native,
						english: title.english,
						romaji: title.romaji,
					},
		tags: tags?.flatMap((tag) => (tag == null ? [] : [{ name: tag.name }])),
		staff: matchStaff?.edges?.flatMap((edge) => {
			const name = edge?.node?.name
			if (name == null) {
				return []
			}
			return [
				{
					name: {
						userPreferred: name.userPreferred,
						full: name.full,
						native: name.native,
					},
				},
			]
		}),
	}
}

interface MediaListMapEntry {
	media: MatchableMediaNode
	originalEntry: AddToList_originalEntry$key
	relations: Map<number, MatchableMediaNode>
}

function mergeMapEntries(
	map: Map<number, MediaListMapEntry>,
	key: number,
	entry: MediaListMapEntry
) {
	const old = map.get(key)
	if (!old) {
		void map.set(key, entry)
		return
	}
	for (const [key, node] of entry.relations.entries()) {
		void old.relations.set(key, node)
	}
}
