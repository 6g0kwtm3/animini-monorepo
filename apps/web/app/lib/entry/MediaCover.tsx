import ReactRelay from "react-relay"

import { useFragment } from "../Network"

import type { ReactNode } from "react"
import type { MediaCover_media$key } from "../../gql/MediaCover_media.graphql"

const { graphql } = ReactRelay

import { tv } from "@animedes/components/tailwind-variants"

const cover = tv({
	base: "bg-cover bg-center object-cover object-center in-[.transitioning]:[view-transition-name:media-cover]",
})

import { numberToString } from "@animedes/components/numberToString"
import * as Ariakit from "@ariakit/react"

interface MediaCoverProps extends Ariakit.RoleProps<"img"> {
	media: MediaCover_media$key
}

export function MediaCover({ media, ...props }: MediaCoverProps): ReactNode {
	const data = useFragment(
		graphql`
			fragment MediaCover_media on Media
			@throwOnFieldError
			@argumentDefinitions(
				extraLarge: { type: "Boolean", defaultValue: false }
			) {
				coverImage {
					extraLarge @include(if: $extraLarge)
					large
					medium
				}
			}
		`,
		media
	)

	const src =
		data.coverImage?.extraLarge
		?? data.coverImage?.large
		?? data.coverImage?.medium
	return (
		src && (
			<Ariakit.Role.img
				src={src}
				loading="lazy"
				sizes="auto"
				srcSet={(
					[
						[100, data.coverImage?.medium],
						[230, data.coverImage?.large],
						[460, data.coverImage?.extraLarge],
					] as const
				)
					.map(([width, url]) =>
						url ? `${url} ${numberToString(width)}w` : null
					)
					.filter(Boolean)
					.join(", ")}
				alt=""
				width={230}
				height={320}
				{...props}
				style={{
					backgroundImage: data.coverImage?.medium
						? `url(${data.coverImage.medium})`
						: undefined,
					...props.style,
				}}
				className={cover({ className: props.className })}
			></Ariakit.Role.img>
		)
	)
}
