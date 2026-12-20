/**
 * Recommendation-based sort orders for the media list.
 *
 * Two modes (per ANIMEDES-193 spec, amended by ANIMEDES-194):
 * - "authors": an entry is recommended when its credited staff (Story / Art /
 *   Original Creator) also work on other entries of the user's list; the more
 *   entries a credited staff member is on, the more it lifts the entries that
 *   share them. Favourites play no part.
 * - "sequels": entry is recommended when it is a SEQUEL of an entry that is
 *   COMPLETED.
 *
 * Completed entries are never recommended (they are not next work). The
 * recommended band comes first, ordered by score, and the rest keeps the
 * default order.
 */

import { MediaListSort } from "./MediaListSort"

/**
 * AniList production roles that count as authorship, matched exactly after
 * normalization (so "Story & Art" is not "Story").
 */
const CREDITED_ROLES = new Set(["art", "original creator", "story"])

function normalizeRole(role: null | string | undefined): string {
	if (role == null) {
		return ""
	}
	return role.trim().toLowerCase().replace(/\s+/g, " ")
}

/**
 * Fail closed: empty, missing and unlisted roles are not authorship.
 */
export function isCreditedRole(role: null | string | undefined): boolean {
	const normalized = normalizeRole(role)
	if (normalized === "") {
		return false
	}
	return CREDITED_ROLES.has(normalized)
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

export interface StaffEdge {
	id: number
	role: null | string | undefined
}

/** Staff ids credited as authors on one media, each counted once. */
export function creditedStaffIds(
	staff: Iterable<StaffEdge> | null | undefined
): number[] {
	const ids = new Set<number>()
	for (const edge of staff ?? []) {
		if (isCreditedRole(edge.role)) {
			void ids.add(edge.id)
		}
	}
	return [...ids]
}

export interface AuthorAffinityInput {
	/** Status of the entry the row renders (e.g. "COMPLETED"). Missing ⇒ not recommended. */
	status: null | string | undefined
	/** Staff edges on the entry's media, with their production role per edge. */
	staff: Iterable<StaffEdge> | null | undefined
}

/**
 * Author-affinity score per item: the sum, over the item's credited staff, of
 * how many items in the list credit that person.
 */
export function authorAffinityScores(
	items: readonly AuthorAffinityInput[]
): number[] {
	const credited = items.map((item) => creditedStaffIds(item.staff))

	const entriesPerStaff = new Map<number, number>()
	for (const ids of credited) {
		for (const id of ids) {
			void entriesPerStaff.set(id, (entriesPerStaff.get(id) ?? 0) + 1)
		}
	}

	return credited.map((ids) =>
		ids.reduce((total, id) => total + (entriesPerStaff.get(id) ?? 0), 0)
	)
}

/**
 * Highest score first, stable on ties; completed entries and entries with no
 * authored overlap keep the default order at the end.
 */
export function sortByAuthorAffinity<T extends AuthorAffinityInput>(
	items: readonly T[]
): T[] {
	const scores = authorAffinityScores(items)

	const recommended = items
		.flatMap((item, index) => {
			const score = scores[index] ?? 0
			return item.status != null && item.status !== "COMPLETED" && score > 0
				? [{ item, score, index }]
				: []
		})
		.sort((a, b) => b.score - a.score || a.index - b.index)

	const recommendedIndexes = new Set(recommended.map(({ index }) => index))

	return [
		...recommended.map(({ item }) => item),
		...items.filter((_, index) => !recommendedIndexes.has(index)),
	]
}

export interface SequelInput {
	/** Status of the entry the row renders (e.g. "COMPLETED"). Missing ⇒ not recommended. */
	status: null | string | undefined
	/** Media ids of the PREQUEL-relation parents on the entry's media. */
	sequelParentIds: Iterable<number> | undefined
	/** Media ids of COMPLETED entries in the list (sequel parent check). */
	completedParentIds: ReadonlySet<number>
}

/**
 * Binary sequel signal: the entry is not completed and one of its prequels is a
 * completed entry of the list. Missing status or relations fail closed.
 */
export function isRecommendedSequel(input: SequelInput): boolean {
	if (input.status == null || input.status === "COMPLETED") {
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
