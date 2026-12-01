import {
	ListItem,
	ListItemAvatar,
	ListItemContent,
	ListItemContentTitle,
	ListItemTrailingSupportingText,
} from "@animedes/components/List"
// @boundaries-ignore source-exported private packages
import { A } from "@anitrove/a"
// @boundaries-ignore source-exported private packages
import { usePrefetch } from "@anitrove/a/prefetch"
import ReactRelay from "react-relay"

import { MediaCover } from "../entry/MediaCover"
import { useFragment } from "../Network"
import { route_media } from "../route"

import type { ComponentProps } from "react"
import type { SearchItem_media$key } from "~/gql/SearchItem_media.graphql"
const { graphql } = ReactRelay

interface SearchItemProps extends ComponentProps<typeof ListItem> {
	media: SearchItem_media$key
}

export function SearchItem({ media, ...props }: SearchItemProps) {
	const data = useFragment(
		graphql`
			fragment SearchItem_media on Media @throwOnFieldError {
				id
				type
				title {
					userPreferred @required(action: LOG)
				}
				...MediaCover_media @alias
			}
		`,
		media
	)

	const prefetch = usePrefetch(
		`/:locale?/media/:mediaId`,
		{ mediaId: data.id },
		async (args) => {
			await import("~/routes/Media/route").then(({ clientLoader }) =>
				clientLoader(args)
			)
		}
	)

	return (
		data.title != null && (
			<ListItem
				{...props}
				render={
					<A
						href={route_media({ id: Number(data.id) })}
						title={data.title.userPreferred}
						onMouseEnter={prefetch}
						onFocus={prefetch}
					/>
				}
			>
				<ListItemAvatar>
					<MediaCover media={data.MediaCover_media} />
				</ListItemAvatar>

				<ListItemContent>
					<ListItemContentTitle>
						{data.title.userPreferred}
					</ListItemContentTitle>
				</ListItemContent>

				{data.type ? (
					<ListItemTrailingSupportingText>
						{data.type.toLowerCase()}
					</ListItemTrailingSupportingText>
				) : null}
			</ListItem>
		)
	)
}
