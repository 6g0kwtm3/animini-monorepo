import { BreadcrumbItem } from "@animedes/components/Breadcrumb"
import { Card } from "@animedes/components/Card"
import { List } from "@animedes/components/List"
// import {} from 'glob'
import { Loading, Skeleton } from "@animedes/components/Skeleton"
import { ExtraOutlet, ExtraOutlets } from "@animedes/extra-outlet"
import { precompileStyles } from "@animedes/unstyled"
import * as Ariakit from "@ariakit/react"
import { captureException } from "@sentry/react-router"
import { Suspense, useMemo, useState } from "react"
import ReactRelay from "react-relay"
import {
	Outlet,
	isRouteErrorResponse,
	useRouteError,
	useSearchParams,
	type ClientActionFunction,
	type ClientLoaderFunctionArgs,
} from "react-router"
import { type routeNavRecommendationsQuery } from "~/gql/routeNavRecommendationsQuery.graphql"
import { type routeNavUserListEntriesQuery } from "~/gql/routeNavUserListEntriesQuery.graphql"
import { client_get_client } from "~/lib/client"
import { AddToList } from "~/lib/entry/AddToList"
import { MediaListItem } from "~/lib/entry/MediaListItem"
import { ProgressIncrement } from "~/lib/entry/Progress"
import { increment } from "~/lib/entry/progress/ProgressIncrement"
import { SyncMedia } from "~/lib/entry/SyncMedia"
import { MediaListSort } from "~/lib/MediaListSort"
import {
	loadQuery,
	usePreloadedQuery,
	type NodeAndQueryFragment,
} from "~/lib/Network"
import {
	isRecommended,
	sortRecommendedFirst,
	type RecommendationMode,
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

const { graphql } = ReactRelay

const NavUserListEntriesQuery = graphql`
	query routeNavUserListEntriesQuery($userName: String!, $type: MediaType!)
	@raw_response_type
	@throwOnFieldError {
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
									...MediaListItem_media @alias
									...AddToList_media @alias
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
 * Optional recommendation data, requested only when a recommendation sort is
 * selected. Kept out of the required list query so a field error here disables
 * recommendations without failing the list render, and so list loads without
 * a recommendation sort never pay the staff/favourites fetch cost.
 */
const NavUserListRecommendationsQuery = graphql`
	query routeNavRecommendationsQuery($userName: String!, $type: MediaType!)
	@raw_response_type
	@throwOnFieldError {
		MediaListCollection(userName: $userName, type: $type) {
			lists {
				entries {
					id
					status
					media {
						id
						staff(page: 1, perPage: 25) {
							edges {
								role
								node {
									id
								}
							}
						}
					}
				}
			}
		}
		User(name: $userName) {
			favourites {
				staff(page: 1, perPage: 25) {
					edges {
						node {
							id
						}
					}
				}
			}
		}
	}
`

/**
 * Recommendation-only data is fetched only when a recommendation sort is
 * selected, so a plain list load never pays for staff/favourites data.
 */
function fetchSelectedList(args: ClientLoaderFunctionArgs) {
	const params = Params.assert(args.params)
	const searchParams = new URL(args.request.url).searchParams
	const sortValue = searchParams.get("sort")
	const isRecommendationSort =
		sortValue === MediaListSort.RecommendedAuthors
		|| sortValue === MediaListSort.RecommendedSequels

	const type = ({ animelist: "ANIME", mangalist: "MANGA" } as const)[
		params.typelist
	]

	const selectedList = args.context.get(
		loadQuery
	)<routeNavUserListEntriesQuery>(NavUserListEntriesQuery, {
		userName: params.userName,
		type,
	})

	const recommendations = isRecommendationSort
		? args.context.get(loadQuery)<routeNavRecommendationsQuery>(
				NavUserListRecommendationsQuery,
				{ userName: params.userName, type }
			)
		: undefined

	return { selectedList, recommendations, params }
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
type RecommendationData = ReturnType<
	typeof usePreloadedQuery<routeNavRecommendationsQuery>
>

function AwaitList(props: Route.ComponentProps) {
	const [searchParams] = useSearchParams()
	const sortValue = searchParams.get("sort")

	const data = usePreloadedQuery(props.loaderData.query.selectedList)

	// Recommendation-only data is loaded only when a recommendation sort is
	// selected (see fetchSelectedList). When present, a dedicated sub-component
	// reads it through usePreloadedQuery so hook order is stable.
	const recommendations = props.loaderData.query.recommendations
	const mode: null | RecommendationMode =
		sortValue === MediaListSort.RecommendedAuthors
			? "authors"
			: sortValue === MediaListSort.RecommendedSequels
				? "sequels"
				: null

	if (recommendations == null || mode == null) {
		return (
			<ListBody
				params={props.params}
				loaderData={props.loaderData}
				data={data}
				mode={null}
				recData={null}
			/>
		)
	}
	return (
		<RecommendationsBody
			params={props.params}
			loaderData={props.loaderData}
			recommendations={recommendations}
			data={data}
			mode={mode}
		/>
	)
}

function RecommendationsBody({
	params,
	loaderData,
	recommendations,
	data,
	mode,
}: {
	data: ListData
	loaderData: Route.ComponentProps["loaderData"]
	mode: RecommendationMode
	params: Route.ComponentProps["params"]
	recommendations: NodeAndQueryFragment<routeNavRecommendationsQuery>
}) {
	const recData = usePreloadedQuery(recommendations)
	return (
		<ListBody
			params={params}
			loaderData={loaderData}
			data={data}
			mode={mode}
			recData={recData}
		/>
	)
}

function ListBody({
	params,
	loaderData,
	data,
	mode,
	recData,
}: {
	data: ListData
	loaderData: Route.ComponentProps["loaderData"]
	mode: null | RecommendationMode
	params: Route.ComponentProps["params"]
	recData: null | RecommendationData
}) {
	const { allEntries, mediaList, output, estimateSize } = useMemo(() => {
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

		const output = mediaList
			.entries()
			.filter(([id]) => selectedIds.has(id))
			.flatMap(([id, { media, relations, originalEntry }]) => {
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
			})
			.toArray()

		// Favourites are collected unfiltered: every favourite staff id is a
		// candidate, not just those whose production role looks author-like.
		const favouriteAuthorIds = new Set(
			recData?.User?.favourites?.staff?.edges?.flatMap((edge) =>
				edge?.node?.id != null ? [Number(edge.node.id)] : []
			) ?? []
		)

		const completedParentIds = new Set(
			[...allEntries.entries()]
				.filter(([, entry]) => entry.status === "COMPLETED")
				.map(([id]) => id)
		)

		// Per-entry recommendation signal, from the conditional recommendations query.
		const signalsByMediaId = new Map<
			number,
			{
				sequelParentIds: number[]
				staff: { id: number; role: null | string | undefined }[]
				status: null | string | undefined
			}
		>()
		for (const entry of recData?.MediaListCollection?.lists?.flatMap(
			(list) => list?.entries
		) ?? []) {
			if (entry?.media?.id == null) {
				continue
			}
			const mediaId = Number(entry.media.id)
			void signalsByMediaId.set(mediaId, {
				status: entry.status,
				staff:
					entry.media.staff?.edges?.flatMap((edge) =>
						edge?.node?.id != null
							? [{ id: Number(edge.node.id), role: edge.role }]
							: []
					) ?? [],
				sequelParentIds: (allEntries.get(mediaId)?.media.relations?.edges ?? [])
					.filter((edge) => edge?.relationType === "PREQUEL")
					.flatMap((edge) =>
						edge?.node?.id != null ? [Number(edge.node.id)] : []
					),
			})
		}

		const signalForRow = (row: {
			id: number
			relations: Map<number, unknown>
		}) => {
			const direct = signalsByMediaId.get(row.id)
			if (direct) {
				return direct
			}
			for (const partId of row.relations.keys()) {
				const part = signalsByMediaId.get(partId)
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

		const finalOutput =
			mode == null
				? output
				: sortRecommendedFirst(grouped, (group) => {
						const item = group[0]
						if (item?.type !== "MediaListItem") {
							return false
						}
						const signal = signalForRow(item)
						return isRecommended(
							{
								status: signal?.status,
								staff: signal?.staff,
								favouriteAuthorIds,
								sequelParentIds: signal?.sequelParentIds,
								completedParentIds,
							},
							mode
						)
					}).flatMap((group) => group)

		return {
			allEntries,
			mediaList,
			output: finalOutput,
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
	}, [data?.MediaListCollection.lists, params.selected, mode, recData])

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

	return (
		<div ref={setRef} className="">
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
interface MediaListMapEntry {
	media: {
		AddToList_media: AddToList_media$key
		MediaListItem_media: MediaListItem_media$key
	}
	originalEntry: AddToList_originalEntry$key
	relations: Map<
		number,
		{
			AddToList_media: AddToList_media$key
			MediaListItem_media: MediaListItem_media$key
		}
	>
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
