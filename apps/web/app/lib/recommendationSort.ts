/**
 * Recommendation-based sort orders for the media list.
 *
 * Two modes (per ANIMEDES-193 spec):
 * - "authors": entry is recommended when the user's favourited staff include an
 *   author-like member on the entry's media and the entry is not COMPLETED.
 * - "sequels": entry is recommended when it is a SEQUEL of an entry that is
 *   COMPLETED and the entry itself is not COMPLETED.
 *
 * Binary signal per item; the two bands keep default order (stable split).
 */

/**
 * Author-like role tokens, matched case-insensitively as substrings over the
 * normalized edge role (lowercase, trimmed, internal whitespace collapsed).
 * Kept deliberately small so the fix is a one-line constant.
 */
export const AUTHOR_ROLE_TOKENS = [
	"story",
	"writer",
	"author",
	"manga",
	"illustrator",
	"artist",
	"scenario",
	"script",
] as const

export function normalizeRole(role: null | string | undefined): string {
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

export interface RecommendationInput {
	/** Status of the entry the row renders (e.g. "COMPLETED"). Missing ⇒ not COMPLETED. */
	status: null | string | undefined
	/** Staff ids on the entry's media. */
	staffIds: Iterable<number> | undefined
	/** Favourited author-like staff ids (already filtered by isAuthorLikeRole). */
	favouriteAuthorIds: ReadonlySet<number>
	/** Media ids of SEQUEL-relation parents on the entry's media. */
	sequelParentIds: Iterable<number> | undefined
	/** Media ids of COMPLETED entries in the list (sequel parent check). */
	completedParentIds: ReadonlySet<number>
}

/**
 * Binary recommendation signal for a single displayed entry. Fail closed:
 * anything missing means "not recommended".
 */
export function isRecommended(
	input: RecommendationInput,
	mode: RecommendationMode
): boolean {
	if (input.status === "COMPLETED") {
		return false
	}

	if (mode === "authors") {
		for (const id of input.staffIds ?? []) {
			if (input.favouriteAuthorIds.has(id)) {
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
