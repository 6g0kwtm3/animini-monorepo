import { BreadcrumbItem } from "@animedes/components/Breadcrumb"
import { Card } from "@animedes/components/Card"
import { List } from "@animedes/components/List"
import { numberToString } from "@animedes/components/numberToString"
// import {} from 'glob'
import { Loading, Skeleton } from "@animedes/components/Skeleton"
import { ExtraOutlet, ExtraOutlets } from "@animedes/extra-outlet"
import { precompileStyles } from "@animedes/unstyled"
import * as Ariakit from "@ariakit/react"
import { captureException } from "@sentry/react-router"
import { Suspense, useEffect, useMemo, useState } from "react"
import ReactRelay from "react-relay"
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
import { useListSearch } from "~/lib/media-search/list-search"
import { matchesGroup, parseQuery } from "~/lib/media-search/query"
import { loadQuery, usePreloadedQuery } from "~/lib/Network"
import { m } from "~/lib/paraglide"
import {
	isRecommendedSequel,
	recommendationMode,
	sortByAuthorAffinity,
	sortRecommendedFirst,
	type RecommendationMode,
	type StaffEdge,
} from "~/lib/recommendationSort"

import { Params, SetStatusFormData } from "./schema"
import { useWindowVirtualizer } from "./use-window-virtualizer"

import type { Route } from "./+types/route"
import type { AnitomyResult } from "anitomy"
import type { ComponentRef, ReactNode } from "react"
import type { AddToList_media$key } from "~/gql/AddToList_media.graphql"
import type { AddToList_originalEntry$key } from "~/gql/AddToList_originalEntry.graphql"
import type { MediaListItem_media$key } from "~/gql/MediaListItem_media.graphql"
import type { routeUserSetStatusMutation } from "~/gql/routeUserSetStatusMutation.graphql"
import type { MatchableMedia } from "~/lib/media-search/query"

const { graphql } = ReactRelay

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
									... on Media {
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
										matchStaff: staff(perPage: 10) @catch(to: NULL) {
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
						... on Media {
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
							# perPage: 10 caps matcher coverage to the first 10 staff credits (issue scope);
							# searches matching later credits are intentionally not covered
							matchStaff: staff(perPage: 10) @catch(to: NULL) {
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

	return (
		<ListBody
			params={props.params}
			loaderData={props.loaderData}
			data={data}
			mode={mode}
		/>
	)
}

function ListBody({
	params,
	loaderData,
	data,
	mode,
}: {
	data: ListData
	loaderData: Route.ComponentProps["loaderData"]
	mode: null | RecommendationMode
	params: Route.ComponentProps["params"]
}) {
	const { jumpSignal, query } = useListSearch()
	const terms = useMemo(() => parseQuery(query), [query])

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

		const completedParentIds = new Set(
			[...allEntries.entries()]
				.filter(([, entry]) => entry.status === "COMPLETED")
				.map(([id]) => id)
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
				status: entry?.status,
				staff: staffOf(entry),
				sequelParentIds: (entry?.media.relations?.edges ?? [])
					.filter((edge) => edge?.relationType === "PREQUEL")
					.flatMap((edge) =>
						edge?.node?.id != null ? [Number(edge.node.id)] : []
					),
			}
		})

		const collectionStaff = [...allEntries.values()].map((entry) => ({
			staff: staffOf(entry),
		}))

		const finalOutput =
			mode == null
				? output
				: mode === "authors"
					? sortByAuthorAffinity(groupEntryData, collectionStaff).flatMap(
							({ group }) => group
						)
					: sortRecommendedFirst(groupEntryData, (data) =>
							isRecommendedSequel({ ...data, completedParentIds })
						).flatMap(({ group }) => group)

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

	useEffect(() => {
		if (jumpSignal === 0) return
		ref?.scrollIntoView({ block: "start" })
	}, [jumpSignal, ref])

	if (data == null) {
		return null
	}

	const searching = terms.length !== 0

	return (
		<div
			ref={setRef}
			className=""
			style={{ scrollMarginBlockStart: "var(--app-bar-height, 4rem)" }}
		>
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
			{searching && matchedCount === 0 ? (
				<p className="text-body-md text-on-surface-variant px-4 py-6">
					{m.list_search_empty()}
				</p>
			) : (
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
			)}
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
	MediaListItem_media: MediaListItem_media$key
	matchStaff?: null | {
		edges?:
			| null
			| readonly (
					| null
					| undefined
					| { node?: null | { name?: MatchableStaffName | null } }
			  )[]
	}
	synonyms?: null | readonly (null | string | undefined)[]
	tags?: null | readonly (null | undefined | { name?: null | string })[]
	title?: null | {
		english?: null | string
		native?: null | string
		romaji?: null | string
		userPreferred?: null | string
	}
}

interface MatchableStaffName {
	userPreferred?: null | string
	full?: null | string
	native?: null | string
}

/**
 * Narrows a raw list-query node to what the matcher reads, so the query is not
 * carrying fields this file never touches.
 */
function toMatchable(node: MatchableMediaNode): MatchableMedia {
	const { matchStaff, synonyms, tags, title } = node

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
