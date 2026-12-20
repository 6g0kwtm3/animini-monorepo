import { Badge } from "@animedes/components/Badge"
import {
	ListItem,
	ListItemContent,
	ListItemContentSubtitle,
	ListItemContentTitle,
	ListItemImg,
} from "@animedes/components/List"
import * as Predicate from "@animedes/components/Predicate"
import { Skeleton } from "@animedes/components/Skeleton"
import { mergeStyles } from "@animedes/unstyled"
import { Box } from "@animedes/unstyled/box"
import { CompositeItem, CompositeRow } from "@ariakit/react"
import ReactRelay from "react-relay"
import { m } from "~/lib/paraglide"
import MaterialSymbolsStarOutline from "~icons/material-symbols/star-outline"
import MaterialSymbolsTimerOutline from "~icons/material-symbols/timer-outline"
import MaterialSymbolsVisibilityOff from "~icons/material-symbols/visibility-off"

import { useFragment } from "../Network"
import { MediaCover } from "./MediaCover"
import { styles } from "./MediaListItem.styles" with { type: "macro" }
import { MediaTitle } from "./MediaTitle"
import { formatWatch } from "./ToWatch"

import type { ComponentProps, ReactNode } from "react"
import type { MediaListItem_entry$key } from "~/gql/MediaListItem_entry.graphql"
import type {
	MediaListItem_media$key,
	MediaStatus,
} from "~/gql/MediaListItem_media.graphql"
import type {
	MediaListItemSubtitle_entry$key,
	MediaType,
} from "~/gql/MediaListItemSubtitle_entry.graphql"

const { graphql } = ReactRelay

const MediaListItem_entry = graphql`
	fragment MediaListItem_entry on MediaList @throwOnFieldError {
		id
		private
		...MediaListItemSubtitle_entry @alias
	}
`

/* eslint-disable eslint-plugin-relay/unused-fields -- match fields are consumed by the media-search matcher wiring (ANIMEDES-200), not by this component */
const MediaListItem_media = graphql`
	fragment MediaListItem_media on Media
	@throwOnFieldError
	@argumentDefinitions(
		themeMediaListItem: {
			type: "Boolean!"
			provider: "~/lib/entry/MediaListItem_themeMediaListItem.relayprovider.ts"
		}
	) {
		id
		status(version: 2)
		coverImage @include(if: $themeMediaListItem) {
			theme @catch(to: NULL)
		}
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
		staff(perPage: 10) {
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
		...MediaCover_media @alias
		...MediaTitle_media @alias
	}
`
/* eslint-enable eslint-plugin-relay/unused-fields */

interface MediaListItemProps extends ComponentProps<typeof ListItem> {
	children?: ReactNode
	entry: MediaListItem_entry$key | null | undefined
	media: MediaListItem_media$key
	type: "anime" | "manga"
}

export function MediaListItem({
	entry: entryKey,
	media: mediaKey,
	children,
	type,
	...props
}: MediaListItemProps): ReactNode {
	const entry = useFragment(MediaListItem_entry, entryKey)
	const data = useFragment(MediaListItem_media, mediaKey)
	const status =
		data.status != null ? getStatusPresentation(data.status, type) : null

	return (
		<ListItem
			{...props}
			data-testid="media-list-item"
			style={mergeStyles(
				data.coverImage?.theme ?? undefined,
				styles.item,
				props.style
			)}
			render={<CompositeRow></CompositeRow>}
		>
			<Box style={styles.avatar}>
				<ListItemImg>
					<Skeleton full>
						<MediaCover media={data.MediaCover_media} />
					</Skeleton>
				</ListItemImg>
				{entry?.private ? (
					<Badge data-testid="private-badge">
						<MaterialSymbolsVisibilityOff></MaterialSymbolsVisibilityOff>
					</Badge>
				) : null}
			</Box>
			<ListItemContent
				render={
					<CompositeItem
						render={<a href={`https://anilist.co/${type}/${data.id}/`}></a>}
					/>
				}
			>
				<ListItemContentTitle>
					<Skeleton>
						<MediaTitle media={data.MediaTitle_media}></MediaTitle>
					</Skeleton>
				</ListItemContentTitle>
				<ListItemContentSubtitle style={styles.subtitle}>
					{status ? (
						<>
							<Box data-testid="media-status" style={status.style}>
								• {status.label}
							</Box>
							{entry ? <>&middot;</> : null}
						</>
					) : null}
					<Skeleton className="max-w-[21.666666666666668ch]">
						{entry ? (
							<MediaListItemSubtitle
								entry={entry.MediaListItemSubtitle_entry}
							/>
						) : null}
					</Skeleton>
				</ListItemContentSubtitle>
			</ListItemContent>
			{children}
		</ListItem>
	)
}

const MediaListItemSubtitle_entry = graphql`
	fragment MediaListItemSubtitle_entry on MediaList @throwOnFieldError {
		id
		score
		toWatch
		media {
			id
			type
		}
	}
`

function getStatusPresentation(status: MediaStatus, type: "anime" | "manga") {
	const manga = type === "manga"

	switch (status) {
		case "CANCELLED":
			return {
				label: m.media_status_cancelled(),
				style: styles.statusCancelled,
			}
		case "FINISHED":
			return {
				label: manga
					? m.media_finished_publishing()
					: m.media_finished_airing(),
				style: styles.statusFinished,
			}
		case "HIATUS":
			return { label: m.media_status_hiatus(), style: styles.statusHiatus }
		case "NOT_YET_RELEASED":
			return {
				label: manga ? m.media_not_yet_published() : m.media_not_yet_aired(),
				style: styles.statusNotYetReleased,
			}
		case "RELEASING":
			return {
				label: manga ? m.media_publishing() : m.media_airing(),
				style: styles.statusAiring,
			}
		case "%future added value":
		default:
			return null
	}
}

function MediaListItemSubtitle(props: {
	entry: MediaListItemSubtitle_entry$key
}): ReactNode {
	const entry = useFragment(MediaListItemSubtitle_entry, props.entry)
	// const root = useRawRouteLoaderData<typeof rootLoader>("root")

	const watch = entry.toWatch
	return (
		<>
			<div>
				<MaterialSymbolsStarOutline className="i-inline inline" /> {entry.score}
			</div>

			{entry.media?.type === ("ANIME" satisfies MediaType)
				&& Predicate.isNumber(watch) && (
					<>
						&middot;
						<div>
							<MaterialSymbolsTimerOutline className="i-inline inline" />{" "}
							{watch > 0
								? m.time_to_watch({ time: formatWatch(watch) })
								: m.nothing_to_watch()}
						</div>
					</>
				)}
		</>
	)
}
