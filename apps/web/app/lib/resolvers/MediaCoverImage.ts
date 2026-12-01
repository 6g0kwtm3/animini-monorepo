import ReactRelay from "react-relay"

import { readFragment } from "../Network"
import { getThemeFromHex, type Theme } from "../theme"

import type { Theme_mediaCover$key } from "../../gql/Theme_mediaCover.graphql"
const { graphql } = ReactRelay

/**
 * @relayField MediaCoverImage.theme: RelayResolverValue
 * @rootFragment Theme_mediaCover
 */
export function theme(key: Theme_mediaCover$key): null | Theme {
	const media = readFragment(
		graphql`
			fragment Theme_mediaCover on MediaCoverImage @throwOnFieldError {
				color
			}
		`,
		key
	)

	return media.color ? getThemeFromHex(media.color) : null
}
