import { Card } from "@animedes/components/Card"
import {
	List,
	ListItem,
	ListItemContent,
	ListItemImg,
	ListItemContentSubtitle as ListItemSubtitle,
	ListItemContentTitle as ListItemTitle,
} from "@animedes/components/List"
// @boundaries-ignore source-exported private packages
import { A } from "@anitrove/a"
// @boundaries-ignore source-exported private packages
import * as design from "@anitrove/design"
// @boundaries-ignore source-exported private packages
import { utilities } from "@anitrove/design"
// @boundaries-ignore source-exported private packages
import { mergeStyles, precompileStyles } from "@anitrove/unstyled"
// @boundaries-ignore source-exported private packages
import { Box } from "@anitrove/unstyled/box"
// console.log(R)
import { ErrorBoundary } from "@sentry/react-router"
import { Suspense } from "react"
import ReactRelay, { useLazyLoadQuery } from "react-relay"
import { MediaCover } from "~/lib/entry/MediaCover"
import { route_media } from "~/lib/route"

import type { ComponentProps } from "react"
import type { MediaLinkCardQuery } from "~/gql/MediaLinkCardQuery.graphql"
const { graphql } = ReactRelay

interface MediaLinkProps extends Omit<ComponentProps<typeof A>, "href"> {
	mediaId: number
	type: "anime" | "manga"
	slug?: string
}

export function MediaLink({ mediaId, type, slug, ...props }: MediaLinkProps) {
	const fallback = (
		<>
			{route_media({ id: mediaId })}
			{slug ?? ""}
		</>
	)

	return (
		<A href={route_media({ id: mediaId })} {...props}>
			<ErrorBoundary fallback={fallback}>
				<Suspense fallback={fallback}>
					<MediaCard mediaId={mediaId} type={type}></MediaCard>
				</Suspense>
			</ErrorBoundary>
		</A>
	)
}

function MediaCard(props: { mediaId: number; type: "anime" | "manga" }) {
	const media = useLazyLoadQuery<MediaLinkCardQuery>(
		graphql`
			query MediaLinkCardQuery($id: Int) @raw_response_type @throwOnFieldError {
				Media(id: $id) {
					title {
						userPreferred
					}
					coverImage {
						theme @catch(to: NULL)
					}
					...MediaCover_media @alias
				}
			}
		`,
		{ id: props.mediaId }
	).Media

	return (
		media && (
			<Box
				style={mergeStyles(
					media.coverImage?.theme ?? undefined,
					precompileStyles({
						...utilities.theme({ base: "light", [design.media.dark]: "dark" }),
						...utilities.contrast({
							base: "standard",
							[design.media.contrastMore]: "high",
						}),
						display: "inline-flex",
						overflow: "hidden",
						padding: 0,
						textAlign: "start",
					})
				)}
				render={
					<Card className={`not-prose`} render={<span />}>
						<List style={precompileStyles({ padding: "0" })} render={<span />}>
							<ListItem first last render={<span />}>
								<ListItemImg render={<span></span>}>
									<MediaCover media={media.MediaCover_media} />
								</ListItemImg>
								<ListItemContent render={<span></span>}>
									<ListItemTitle render={<span />}>
										{media.title?.userPreferred}
									</ListItemTitle>
									<ListItemSubtitle render={<span />}>
										{props.type}
									</ListItemSubtitle>
								</ListItemContent>
							</ListItem>
						</List>
					</Card>
				}
			></Box>
		)
	)
}
