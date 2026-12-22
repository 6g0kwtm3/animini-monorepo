/**
 * Media-list ordering.
 *
 * Every `?sort=` value is one comparator, and repeated params chain into
 * tie-breakers: the first sort decides, the second breaks its ties, and so on
 * (`?sort=MediaSort.RecommendedAuthors&sort=MediaSort.IdDesc`). Ties that no
 * requested sort resolves keep the order AniList returned.
 */

import {
	MediaListSort,
	MediaListSortSchema,
	type MediaListSortValue,
} from "./MediaListSort"
import { combineAll, mapInput, string, type Order } from "./Order"
import {
	authorAffinityScores,
	isRecommendable,
	recommendationMode,
	relatedEntryScores,
	type StaffEdge,
} from "./recommendationSort"

/** One sort value, or null when the string names something else. */
export function parseMediaListSort(
	value: null | string | undefined
): MediaListSortValue | null {
	return value != null && MediaListSortSchema.allows(value) ? value : null
}

/**
 * The requested sorts, in priority order. Unknown values and repeats are
 * dropped, so a hand-typed URL cannot reach the comparators.
 */
export function parseMediaListSorts(
	values: readonly (null | string | undefined)[]
): MediaListSortValue[] {
	const sorts: MediaListSortValue[] = []
	for (const value of values) {
		const sort = parseMediaListSort(value)
		if (sort != null && !sorts.includes(sort)) {
			void sorts.push(sort)
		}
	}
	return sorts
}

const ENTRY_FIELD_SORTS = new Set<string>([
	MediaListSort.FinishedOnDesc,
	MediaListSort.ProgressDesc,
	MediaListSort.ScoreDesc,
	MediaListSort.StartedOnDesc,
	MediaListSort.UpdatedTimeDesc,
])

const MEDIA_FIELD_SORTS = new Set<string>([
	MediaListSort.AvgScore,
	MediaListSort.PopularityDesc,
	MediaListSort.StartDateDesc,
])

const requested = (sorts: readonly MediaListSortValue[], group: Set<string>) =>
	sorts.some((sort) => group.has(sort))

/** Whether any requested sort ranks by recommendation. */
export function needsRecommendations(
	sorts: readonly MediaListSortValue[]
): boolean {
	return sorts.some((sort) => recommendationMode(sort) != null)
}

/** Whether any requested sort orders by a field of the list entry itself. */
export function needsEntrySortFields(
	sorts: readonly MediaListSortValue[]
): boolean {
	return requested(sorts, ENTRY_FIELD_SORTS)
}

/**
 * Whether the chain sorts by English title, the one field of the title that
 * nothing else on the list needs.
 */
export function needsEnglishTitle(
	sorts: readonly MediaListSortValue[]
): boolean {
	return sorts.includes(MediaListSort.TitleEnglish)
}

/** Whether any requested sort orders by a field of the entry's media. */
export function needsMediaSortFields(
	sorts: readonly MediaListSortValue[]
): boolean {
	return requested(sorts, MEDIA_FIELD_SORTS)
}

/**
 * AniList FuzzyDate parts as one comparable number (2021-04-13 ⇒ 20210413), or
 * null when the date is unknown.
 */
export function fuzzyDateKey(
	year: null | number | undefined,
	month: null | number | undefined,
	day: null | number | undefined
): null | number {
	if (year == null) {
		return null
	}
	return year * 10_000 + (month ?? 0) * 100 + (day ?? 0)
}

/** What recommendation scores are counted from. */
export interface RecommendationInput {
	/** Media id of the entry. */
	mediaId: number
	status: null | string | undefined
	/** Staff edges on the entry's media. */
	staff: readonly StaffEdge[]
	/** Media ids the entry's media relates to. */
	relatedIds: readonly number[]
}

/** One row of the list — a media list item, or the relations grouped under it. */
export interface SortableRow extends RecommendationInput {
	/** Id of the list entry behind the row, when the media is on the list. */
	entryId: null | number
	/** The title the English-title sort compares: English when the media has one. */
	titleEnglish: string
	progress: null | number
	score: null | number
	updatedAt: null | number
	startedOn: null | number
	finishedOn: null | number
	releaseDate: null | number
	averageScore: null | number
	popularity: null | number
}

interface Ranked<T> {
	item: T
	authorScore: number
	sequelScore: number
}

type RankedRow = Ranked<SortableRow>

/** Highest first, with unknown values last. */
function descending(pick: (row: RankedRow) => null | number | undefined) {
	return (a: RankedRow, b: RankedRow) => {
		const left = pick(a)
		const right = pick(b)
		if (left == null && right == null) {
			return 0
		}
		if (left == null) {
			return 1
		}
		if (right == null) {
			return -1
		}
		return right - left
	}
}

const ORDERS: Readonly<Record<MediaListSortValue, Order<RankedRow>>> = {
	[MediaListSort.TitleEnglish]: mapInput(
		string,
		(row) => row.item.titleEnglish
	),
	[MediaListSort.ScoreDesc]: descending((row) => row.item.score),
	[MediaListSort.ProgressDesc]: descending((row) => row.item.progress),
	[MediaListSort.UpdatedTimeDesc]: descending((row) => row.item.updatedAt),
	[MediaListSort.IdDesc]: descending((row) => row.item.entryId),
	[MediaListSort.StartedOnDesc]: descending((row) => row.item.startedOn),
	[MediaListSort.FinishedOnDesc]: descending((row) => row.item.finishedOn),
	[MediaListSort.StartDateDesc]: descending((row) => row.item.releaseDate),
	[MediaListSort.AvgScore]: descending((row) => row.item.averageScore),
	[MediaListSort.PopularityDesc]: descending((row) => row.item.popularity),
	[MediaListSort.RecommendedAuthors]: descending((row) => row.authorScore),
	[MediaListSort.RecommendedSequels]: descending((row) => row.sequelScore),
}

/**
 * A recommendation score only counts for work that is not completed; any
 * other entry scores 0 and therefore falls behind every recommended one.
 */
function recommendationScore(row: SortableRow, score: number): number {
	return score > 0 && isRecommendable(row.status) ? score : 0
}

/**
 * The rows in the order the sorts ask for, ties falling through to the next
 * sort. `collection` is the whole list, which recommendation scores are
 * counted against even when `items` is a filtered view.
 */
export function orderRows<T extends SortableRow>(
	items: readonly T[],
	sorts: readonly MediaListSortValue[],
	collection: readonly RecommendationInput[] = items
): T[] {
	if (sorts.length === 0) {
		return [...items]
	}

	// Each recommendation score is a pass over the collection, so only pay for
	// the one the chain actually ranks by.
	const authorScores = sorts.includes(MediaListSort.RecommendedAuthors)
		? authorAffinityScores(items, collection)
		: []
	const sequelScores = sorts.includes(MediaListSort.RecommendedSequels)
		? relatedEntryScores(items, collection)
		: []

	const ranked = items.map((item, index) => ({
		item,
		authorScore: recommendationScore(item, authorScores[index] ?? 0),
		sequelScore: recommendationScore(item, sequelScores[index] ?? 0),
	}))

	return ranked
		.toSorted(combineAll(sorts.map((sort) => ORDERS[sort])))
		.map(({ item }) => item)
}
