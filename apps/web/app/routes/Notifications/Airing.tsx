import {
	ListItem,
	ListItemContent,
	ListItemContentSubtitle,
	ListItemContentTitle,
	ListItemImg,
	ListItemTrailingSupportingText,
} from "@animedes/components/List"
import "temporal-polyfill-lite/global"
// @boundaries-ignore source-exported private packages
import { A } from "@anitrove/a"
import ReactRelay from "react-relay"
import { MediaCover } from "~/lib/entry/MediaCover"
import { useFragment } from "~/lib/Network"
import { m } from "~/lib/paraglide"
import { route_media } from "~/lib/route"
import MaterialSymbolsWarningOutline from "~icons/material-symbols/warning-outline"

import { RelativeTimeSince } from "./RelativeTimeSince"

import type { Airing_notification$key } from "~/gql/Airing_notification.graphql"
import type { Airing_viewer$key } from "~/gql/Airing_viewer.graphql"

const { graphql } = ReactRelay

interface AiringProps extends React.ComponentProps<typeof ListItem> {
	notification: Airing_notification$key
	viewer: Airing_viewer$key
}

export function Airing({
	notification: notificationKey,
	viewer: viewerKey,
	...props
}: AiringProps) {
	const notification = useFragment(
		graphql`
			fragment Airing_notification on AiringNotification @throwOnFieldError {
				id
				episode
				createdAt
				media @required(action: LOG) {
					title @required(action: LOG) {
						userPreferred @required(action: LOG)
					}
					id
					...MediaCover_media @alias
				}
			}
		`,
		notificationKey
	)

	const viewer = useFragment(
		graphql`
			fragment Airing_viewer on User @throwOnFieldError {
				id
				unreadNotificationCount
			}
		`,
		viewerKey
	)
	return (
		notification && (
			<ListItem
				render={
					<A href={route_media({ id: Number(notification.media.id) })}></A>
				}
				{...props}
			>
				<ListItemImg>
					<MediaCover media={notification.media.MediaCover_media} />
				</ListItemImg>
				<ListItemContent>
					<ListItemContentTitle>
						{(notification.createdAt ?? 0)
							> (viewer.unreadNotificationCount ?? 0) && (
							<MaterialSymbolsWarningOutline className="i-inline text-tertiary inline" />
						)}{" "}
						{m.episode_aired({ episode: notification.episode })}
					</ListItemContentTitle>
					<ListItemContentSubtitle
						title={notification.media.title.userPreferred}
					>
						{notification.media.title.userPreferred}
					</ListItemContentSubtitle>
				</ListItemContent>
				{notification.createdAt ? (
					<ListItemTrailingSupportingText>
						<RelativeTimeSince
							date={Temporal.Instant.fromEpochMilliseconds(
								notification.createdAt * 1000
							)}
						/>
					</ListItemTrailingSupportingText>
				) : null}
			</ListItem>
		)
	)
}
