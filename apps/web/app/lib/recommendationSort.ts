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
	/** Media id of the entry's media. */
	mediaId: number
	/** Media ids this entry's media relates to. */
	relatedIds: Iterable<number> | undefined
}

/**
 * Connected clusters of list entries through their relations, transitively:
 * a sequel three steps from the entry still counts when every link in between
 * is on the list. Only list entries take part, so a chain you do not own
 * breaks the cluster. Returns the cluster size per media id, itself included.
 */
export function relatedClusterSizes(
	entries: readonly RelatedEntryInput[]
): Map<number, number> {
	const ids = new Set(entries.map((entry) => entry.mediaId))
	const parent = new Map([...ids].map((id) => [id, id] as const))

	const find = (id: number): number => {
		let root = id
		while (parent.get(root) !== root) {
			const next = parent.get(root)
			if (next == null) {
				break
			}
			root = next
		}
		return root
	}

	const union = (a: number, b: number) => {
		const rootA = find(a)
		const rootB = find(b)
		if (rootA !== rootB) {
			void parent.set(rootA, rootB)
		}
	}

	for (const entry of entries) {
		for (const relatedId of entry.relatedIds ?? []) {
			if (relatedId !== entry.mediaId && ids.has(relatedId)) {
				union(entry.mediaId, relatedId)
			}
		}
	}

	const sizes = new Map<number, number>()
	for (const id of ids) {
		const root = find(id)
		void sizes.set(root, (sizes.get(root) ?? 0) + 1)
	}

	const perMedia = new Map<number, number>()
	for (const id of ids) {
		void perMedia.set(id, sizes.get(find(id)) ?? 1)
	}
	return perMedia
}

/**
 * Sequels mode: entries whose franchises are best represented on the list lead
 * — the cluster they belong to, minus themselves, in default order on ties.
 * Completed entries stay in the default band.
 */
export function sortByRelatedEntries<T extends RelatedEntryInput>(
	items: readonly T[],
	collection: readonly RelatedEntryInput[] = items
): T[] {
	const sizes = relatedClusterSizes(collection)

	return sortByScore(items, (item) => (sizes.get(item.mediaId) ?? 1) - 1)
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
