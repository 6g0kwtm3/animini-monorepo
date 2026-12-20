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
 * AniList production roles that count as authorship. Compared exactly after
 * normalization, which drops volume qualifiers such as " (vol. 5; ch. 2)" but
 * keeps distinct roles apart ("Art Director" is not "Art").
 */
const CREDITED_ROLES = new Set([
	"art",
	"original creator",
	"story",
	"story & art",
])

function normalizeRole(role: null | string | undefined): string {
	if (role == null) {
		return ""
	}
	return role
		.trim()
		.toLowerCase()
		.replace(/\s+/g, " ")
		.replace(/\s*\([^()]*\)$/, "")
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

export interface CreditedStaffSource {
	staff: Iterable<StaffEdge> | null | undefined
}

/**
 * Author-affinity score per item: the sum, over the item's credited staff, of
 * how many *other* entries in the collection credit that person. The entry
 * itself does not count, so a work nobody else on the list shares scores 0.
 *
 * Counts come from `collection` (the whole list, every status) while the score
 * is returned for `items`, so the band of a filtered view still reflects the
 * rest of the collection.
 */
export function authorAffinityScores(
	items: readonly CreditedStaffSource[],
	collection: readonly CreditedStaffSource[] = items
): number[] {
	const entriesPerStaff = new Map<number, number>()
	for (const entry of collection) {
		for (const id of creditedStaffIds(entry.staff)) {
			void entriesPerStaff.set(id, (entriesPerStaff.get(id) ?? 0) + 1)
		}
	}

	return items.map((item) =>
		creditedStaffIds(item.staff).reduce(
			(total, id) => total + ((entriesPerStaff.get(id) ?? 1) - 1),
			0
		)
	)
}

/**
 * Highest score first, stable on ties; completed entries and entries that
 * score nothing keep the default order at the end.
 */
function sortByScore<T extends { status: null | string | undefined }>(
	items: readonly T[],
	scoreOf: (item: T, index: number) => number
): T[] {
	const band = items
		.flatMap((item, index) => {
			const score = scoreOf(item, index)
			return item.status != null && item.status !== "COMPLETED" && score > 0
				? [{ item, score, index }]
				: []
		})
		.sort((a, b) => b.score - a.score || a.index - b.index)

	const bandIndexes = new Set(band.map(({ index }) => index))

	return [
		...band.map(({ item }) => item),
		...items.filter((_, index) => !bandIndexes.has(index)),
	]
}

export function sortByAuthorAffinity<T extends AuthorAffinityInput>(
	items: readonly T[],
	collection: readonly CreditedStaffSource[] = items
): T[] {
	const scores = authorAffinityScores(items, collection)

	return sortByScore(items, (_, index) => scores[index] ?? 0)
}

export interface RelatedEntryInput {
	/** Status of the entry the row renders (e.g. "COMPLETED"). Missing ⇒ not recommended. */
	status: null | string | undefined
	/** Media ids this entry's media relates to. */
	relatedIds: Iterable<number> | undefined
	/** Media ids of every entry in the list (all statuses). */
	collectionIds: ReadonlySet<number>
}

/**
 * How many of the entry's related media are already on the list — a sequel in
 * a series you own most of scores highest. An entry never counts itself.
 */
export function relatedEntryScore(input: RelatedEntryInput): number {
	let count = 0
	for (const id of input.relatedIds ?? []) {
		if (input.collectionIds.has(id)) {
			count += 1
		}
	}
	return count
}

/**
 * Sequels mode: entries whose media connect to the most other list entries
 * lead, in default order on ties; completed entries stay in the default band.
 */
export function sortByRelatedEntries<T extends RelatedEntryInput>(
	items: readonly T[]
): T[] {
	return sortByScore(items, relatedEntryScore)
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
