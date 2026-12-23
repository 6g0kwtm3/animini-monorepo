import { describe, expect, it } from "vitest"

import {
	fuzzyDateKey,
	needsEnglishTitle,
	needsEntrySortFields,
	needsMediaSortFields,
	needsRecommendations,
	orderRows,
	parseMediaListSorts,
	type SortableRow,
} from "./mediaListOrdering"
import { MediaListSort } from "./MediaListSort"

const row = (
	props: { mediaId: number } & Partial<Omit<SortableRow, "mediaId">>
): SortableRow => ({
	entryId: props.mediaId,
	titleEnglish: `Title ${props.mediaId}`,
	status: "CURRENT",
	progress: null,
	score: null,
	updatedAt: null,
	startedOn: null,
	finishedOn: null,
	releaseDate: null,
	averageScore: null,
	popularity: null,
	staff: [],
	relatedIds: [],
	...props,
})

/** Media ids in the order the rows come out, for terse assertions. */
const order = (
	rows: readonly SortableRow[],
	sorts: readonly (typeof MediaListSort)[keyof typeof MediaListSort][],
	collection: readonly SortableRow[] = rows
) => orderRows(rows, sorts, collection).map((item) => item.mediaId)

void describe("parseMediaListSorts", () => {
	it("keeps the requested sorts in priority order", () => {
		expect(
			parseMediaListSorts([
				MediaListSort.RecommendedAuthors,
				MediaListSort.IdDesc,
			])
		).toEqual([MediaListSort.RecommendedAuthors, MediaListSort.IdDesc])
	})

	it("drops unknown values, blanks and repeats", () => {
		expect(
			parseMediaListSorts([
				MediaListSort.IdDesc,
				"MediaSort.NotASort",
				"",
				null,
				undefined,
				MediaListSort.IdDesc,
			])
		).toEqual([MediaListSort.IdDesc])
	})

	it("is empty without any sort requested", () => {
		expect(parseMediaListSorts([])).toEqual([])
	})
})

void describe("requested sort fields", () => {
	it("gates recommendation data on a recommendation sort anywhere in the chain", () => {
		expect(needsRecommendations([MediaListSort.IdDesc])).toBe(false)
		expect(
			needsRecommendations([
				MediaListSort.IdDesc,
				MediaListSort.RecommendedSequels,
			])
		).toBe(true)
	})

	it("gates entry fields on the sorts that read the entry", () => {
		expect(needsEntrySortFields([MediaListSort.TitleEnglish])).toBe(false)
		expect(
			needsEntrySortFields([MediaListSort.IdDesc, MediaListSort.ProgressDesc])
		).toBe(true)
	})

	it("gates media fields on the sorts that read the media", () => {
		expect(needsMediaSortFields([MediaListSort.ScoreDesc])).toBe(false)
		expect(needsMediaSortFields([MediaListSort.AvgScore])).toBe(true)
	})

	it("asks for the English title only when the chain sorts by it", () => {
		expect(needsEnglishTitle([MediaListSort.ScoreDesc])).toBe(false)
		expect(
			needsEnglishTitle([MediaListSort.IdDesc, MediaListSort.TitleEnglish])
		).toBe(true)
	})
})

void describe("fuzzyDateKey", () => {
	it("turns FuzzyDate parts into one comparable number", () => {
		expect(fuzzyDateKey(2021, 4, 13)).toBe(20210413)
	})

	it("is null without a year", () => {
		expect(fuzzyDateKey(null, 4, 13)).toBeNull()
		expect(fuzzyDateKey(undefined, undefined, undefined)).toBeNull()
	})
})

void describe("orderRows", () => {
	it("keeps the default order when nothing is requested", () => {
		expect(order([row({ mediaId: 3 }), row({ mediaId: 1 })], [])).toEqual([
			3, 1,
		])
	})

	it("leads with entries whose authors recur, highest score first", () => {
		const rows = [
			row({ mediaId: 1, staff: [{ id: 9, role: "Story" }] }),
			row({ mediaId: 2, staff: [{ id: 7, role: "Story" }] }),
			row({ mediaId: 3, staff: [{ id: 7, role: "Art" }] }),
		]

		// Staff 7 is credited on two entries, so those score 1 each; the author
		// of entry 1 appears nowhere else and scores 0.
		expect(order(rows, [MediaListSort.RecommendedAuthors])).toEqual([2, 3, 1])
	})

	it("breaks ties with the next requested sort", () => {
		const rows = [
			row({ mediaId: 1, entryId: 20, staff: [{ id: 7, role: "Story" }] }),
			row({ mediaId: 2, entryId: 30, staff: [{ id: 7, role: "Story" }] }),
			row({ mediaId: 3, entryId: 10 }),
		]

		expect(order(rows, [MediaListSort.RecommendedAuthors])).toEqual([1, 2, 3])
		expect(
			order(rows, [MediaListSort.RecommendedAuthors, MediaListSort.IdDesc])
		).toEqual([2, 1, 3])
	})

	it("applies the next sort to the entries the first one left unscored", () => {
		const rows = [
			row({ mediaId: 1, entryId: 5, staff: [{ id: 7, role: "Story" }] }),
			row({ mediaId: 2, entryId: 6, staff: [{ id: 7, role: "Art" }] }),
			row({ mediaId: 3, entryId: 10 }),
			row({ mediaId: 4, entryId: 40 }),
		]

		expect(
			order(rows, [MediaListSort.RecommendedAuthors, MediaListSort.IdDesc])
		).toEqual([2, 1, 4, 3])
	})

	it("never recommends completed entries, even when their authors recur", () => {
		const rows = [
			row({
				mediaId: 1,
				status: "COMPLETED",
				staff: [{ id: 7, role: "Story" }],
			}),
			row({ mediaId: 2, status: "PLANNING", staff: [{ id: 7, role: "Art" }] }),
		]

		expect(order(rows, [MediaListSort.RecommendedAuthors])).toEqual([2, 1])
	})

	it("keeps the default order within a band when no sort separates entries", () => {
		const rows = [
			row({ mediaId: 1, staff: [{ id: 7, role: "Story" }] }),
			row({ mediaId: 2 }),
			row({ mediaId: 3, staff: [{ id: 7, role: "Art" }] }),
		]

		expect(order(rows, [MediaListSort.RecommendedAuthors])).toEqual([1, 3, 2])
	})

	it("ranks sequels by how many list entries share their franchise", () => {
		const rows = [
			row({ mediaId: 1, relatedIds: [2] }),
			row({ mediaId: 8, relatedIds: [99] }),
			row({ mediaId: 2, relatedIds: [1] }),
		]

		expect(order(rows, [MediaListSort.RecommendedSequels])).toEqual([1, 2, 8])
	})

	it("orders numbers highest first with unknown values last", () => {
		const rows = [
			row({ mediaId: 1, score: 5 }),
			row({ mediaId: 2 }),
			row({ mediaId: 3, score: 9 }),
			row({ mediaId: 4, score: 5 }),
		]

		expect(order(rows, [MediaListSort.ScoreDesc])).toEqual([3, 1, 4, 2])
	})

	it("orders titles alphabetically", () => {
		const rows = [
			row({ mediaId: 1, titleEnglish: "Bee" }),
			row({ mediaId: 2, titleEnglish: "Ant" }),
			row({ mediaId: 3, titleEnglish: "Cat" }),
		]

		expect(order(rows, [MediaListSort.TitleEnglish])).toEqual([2, 1, 3])
	})

	it("scores the collection, not just the rows it orders", () => {
		const target = row({ mediaId: 1, staff: [{ id: 7, role: "Story" }] })
		const collection = [
			target,
			row({ mediaId: 2, staff: [{ id: 7, role: "Art" }] }),
			row({ mediaId: 3, staff: [{ id: 7, role: "Original Creator" }] }),
		]

		// A filtered view scores against the whole list, so the target carries
		// the two entries outside the view and leads it.
		expect(
			order(
				[row({ mediaId: 9 }), target],
				[MediaListSort.RecommendedAuthors],
				collection
			)
		).toEqual([1, 9])
	})
})
