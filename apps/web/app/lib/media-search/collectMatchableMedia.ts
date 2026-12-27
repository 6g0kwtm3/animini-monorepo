import { toMatchable } from "~/routes/UserListSelected/route"

import type { MatchableMedia } from "./query"
import type { MatchableMediaSearchNode } from "~/routes/UserListSelected/route"

/**
 * A list-query media node the suggestion source reads: the search fragment
 * `toMatchable` narrows, plus its relations' nodes. Deliberately narrower
 * than the generated query type — the popup only needs these rows, so the
 * collector (and its tests) never have to spell out the whole response.
 */
export interface ListMediaNode extends MatchableMediaSearchNode {
	relations?:
		| null
		| undefined
		| {
				edges?:
					| null
					| readonly (
							| null
							| undefined
							| { node?: MatchableMediaSearchNode | null | undefined }
					  )[]
					| undefined
		  }
}

interface ListEntry {
	media?: ListMediaNode | null | undefined
}

export interface ListGroup {
	entries?: null | readonly (ListEntry | null | undefined)[] | undefined
}

/**
 * The slice of the loaded list query the suggestion source reads: every
 * entry's media plus its relations. Null- and undefined-tolerant at every
 * level — the popup is fed whatever the `:selected?` route already loaded,
 * and an empty or partial payload just suggests less.
 */
export type ListEntriesData =
	| null
	| undefined
	| {
			MediaListCollection?:
				| null
				| undefined
				| {
						lists?: null | readonly (ListGroup | null | undefined)[] | undefined
				  }
	  }

/**
 * Flatten the loaded list query into the matchable rows the suggestion popup
 * offers: every entry's media, plus each relation node hanging off it. Null
 * entries, media, and edges are skipped.
 */
export function collectMatchableMedia(data: ListEntriesData): MatchableMedia[] {
	const matchable: MatchableMedia[] = []
	for (const list of data?.MediaListCollection?.lists ?? []) {
		for (const entry of list?.entries ?? []) {
			const media = entry?.media
			if (media == null) continue
			void matchable.push(toMatchable(media))
			for (const edge of media.relations?.edges ?? []) {
				const node = edge?.node
				if (node != null) void matchable.push(toMatchable(node))
			}
		}
	}
	return matchable
}
