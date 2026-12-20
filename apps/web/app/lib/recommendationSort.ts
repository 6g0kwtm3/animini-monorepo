/**
 * Recommendation-based sort orders for the media list.
 *
 * Two modes (per ANIMEDES-193 spec):
 * - "authors": entry is recommended when the user's favourited staff include
 *   an author-like member on the entry's media and the entry is not COMPLETED.
 * - "sequels": entry is recommended when it is a SEQUEL of an entry that is
 *   COMPLETED and the entry itself is not COMPLETED.
 *
 * Binary signal per item; the two bands keep default order (stable split).
 */

import { MediaListSort } from "./MediaListSort"

/**
 * Author-like role tokens, matched case-insensitively as substrings over the
 * normalized edge role (lowercase, trimmed, internal whitespace collapsed).
 * Kept deliberately small so the fix is a one-line constant.
 */
const AUTHOR_ROLE_TOKENS = [
	"story",
	"writer",
	"author",
	"manga",
	"illustrator",
	"artist",
	"scenario",
	"script",
] as const

function normalizeRole(role: null | string | undefined): string {
	if (role == null) {
		return ""
	}
	return role.trim().toLowerCase().replace(/\s+/g, " ")
}

/**
 * Fail closed: empty/missing roles are not author-like.
 */
export function isAuthorLikeRole(role: null | string | undefined): boolean {
	const normalized = normalizeRole(role)
	if (normalized === "") {
		return false
	}
	return AUTHOR_ROLE_TOKENS.some((token) => normalized.includes(token))
}

export type RecommendationMode = "authors" | "sequels"

const MODE_BY_SORT: Readonly<Record<string, RecommendationMode>> = {
	[MediaListSort.RecommendedAuthors]: "authors",
	[MediaListSort.RecommendedSequels]: "sequels",
}

/**
 * Mode of a `?sort=` value, or null for every other sort. The route uses this
 * both to gate the recommendation selections and to pick the ranking.
 */
export function recommendationMode(
	sortValue: null | string | undefined
): null | RecommendationMode {
	if (sortValue == null) {
		return null
	}
	return MODE_BY_SORT[sortValue] ?? null
}

export interface RecommendationInput {
	/** Status of the entry the row renders (e.g. "COMPLETED"). Missing ⇒ not recommended. */
	status: null | string | undefined
	/** Staff edges on the entry's media, with their production role per edge. */
	staff: Iterable<{ id: number; role: null | string | undefined }> | undefined
	/** ALL staff ids the user favourited (unfiltered by role). */
	favouriteAuthorIds: ReadonlySet<number>
	/** Media ids of the PREQUEL-relation parents on the entry's media. */
	sequelParentIds: Iterable<number> | undefined
	/** Media ids of COMPLETED entries in the list (sequel parent check). */
	completedParentIds: ReadonlySet<number>
}

/**
 * Binary recommendation signal for a single displayed entry. Fail closed:
 * anything missing means "not recommended" — completed or missing status
 * never recommends, missing staff never recommends the author band, and
 * missing relations never recommend the sequel band.
 */
export function isRecommended(
	input: RecommendationInput,
	mode: RecommendationMode
): boolean {
	if (input.status == null || input.status === "COMPLETED") {
		return false
	}

	if (mode === "authors") {
		for (const edge of input.staff ?? []) {
			if (
				input.favouriteAuthorIds.has(edge.id)
				&& isAuthorLikeRole(edge.role)
			) {
				return true
			}
		}
		return false
	}

	for (const parentId of input.sequelParentIds ?? []) {
		if (input.completedParentIds.has(parentId)) {
			return true
		}
	}
	return false
}

/**
 * Stable two-band split: recommended items first, default order preserved
 * within each band.
 */
export function sortRecommendedFirst<T>(
	items: readonly T[],
	isRecommendedFn: (item: T) => boolean
): T[] {
	const recommended: T[] = []
	const rest: T[] = []
	for (const item of items) {
		if (isRecommendedFn(item)) {
			void recommended.push(item)
		} else {
			void rest.push(item)
		}
	}
	return [...recommended, ...rest]
}
