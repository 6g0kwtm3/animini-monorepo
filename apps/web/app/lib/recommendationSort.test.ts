import { describe, expect, it } from "vitest"

import { MediaListSort } from "./MediaListSort"
import {
	authorAffinityScores,
	creditedStaffIds,
	isCreditedRole,
	recommendationMode,
	relatedClusterSizes,
	sortByRelatedEntries,
	sortByAuthorAffinity,
	sortRecommendedFirst,
} from "./recommendationSort"

const CURRENT = { status: "CURRENT" } as const

void describe("isCreditedRole", () => {
	it("accepts Story, Art and Original Creator in any casing or spacing", () => {
		expect(isCreditedRole("Story")).toBe(true)
		expect(isCreditedRole("art")).toBe(true)
		expect(isCreditedRole("Original Creator")).toBe(true)
		expect(isCreditedRole("  original   creator ")).toBe(true)
	})

	it("accepts Story & Art, including volume-qualified variants", () => {
		expect(isCreditedRole("Story & Art")).toBe(true)
		expect(isCreditedRole("Story & Art (vol. 5; ch. 2)")).toBe(true)
		expect(isCreditedRole("Story & Art (vols 1-2)")).toBe(true)
		expect(isCreditedRole("Story  ")).toBe(true)
	})

	it("is an exact role match, not a token match", () => {
		expect(isCreditedRole("Original Story")).toBe(false)
		expect(isCreditedRole("Assistant Art")).toBe(false)
		expect(isCreditedRole("Art Director")).toBe(false)
		expect(isCreditedRole("Cover Illustration")).toBe(false)
		expect(isCreditedRole("Translator (English)")).toBe(false)
	})

	it("fails closed on other and missing roles", () => {
		expect(isCreditedRole("Voice Actor")).toBe(false)
		expect(isCreditedRole("Studio")).toBe(false)
		expect(isCreditedRole("")).toBe(false)
		expect(isCreditedRole("   ")).toBe(false)
		expect(isCreditedRole(null)).toBe(false)
		expect(isCreditedRole(undefined)).toBe(false)
	})
})

void describe("creditedStaffIds", () => {
	it("keeps only credited staff and counts each once", () => {
		expect(
			creditedStaffIds([
				{ id: 1, role: "Story" },
				{ id: 2, role: "Voice Actor" },
				{ id: 3, role: "Art" },
				{ id: 1, role: "Original Creator" },
			])
		).toEqual([1, 3])
	})

	it("is empty without staff", () => {
		expect(creditedStaffIds(undefined)).toEqual([])
		expect(creditedStaffIds(null)).toEqual([])
		expect(creditedStaffIds([])).toEqual([])
	})
})

void describe("authorAffinityScores", () => {
	it("scores an entry by how many OTHER entries credit its staff", () => {
		const scores = authorAffinityScores([
			{ staff: [{ id: 1, role: "Story" }] },
			{ staff: [{ id: 1, role: "Art" }] },
			{ staff: [{ id: 2, role: "Story" }] },
			{ staff: [{ id: 3, role: "Voice Actor" }] },
		])

		// Staff 1 is on two entries, so both score 1 (the other one). Staff 2 and
		// the voice actor are on nothing else — and the voice actor never counts.
		expect(scores).toEqual([1, 1, 0, 0])
	})

	it("does not credit an entry for its own staff", () => {
		expect(
			authorAffinityScores([
				{
					staff: [
						{ id: 1, role: "Story" },
						{ id: 2, role: "Art" },
					],
				},
			])
		).toEqual([0])
	})

	it("adds up every credited staff member on an entry", () => {
		const scores = authorAffinityScores([
			{
				staff: [
					{ id: 1, role: "Story" },
					{ id: 2, role: "Art" },
				],
			},
			{ staff: [{ id: 1, role: "Story" }] },
		])

		// First entry: staff 1 on one other entry + staff 2 on none = 1. Second:
		// staff 1 on one other entry = 1.
		expect(scores).toEqual([1, 1])
	})

	it("counts the whole collection, not just the scored items", () => {
		const entry = { staff: [{ id: 2, role: "Story" }] }
		const scores = authorAffinityScores(
			[entry],
			[
				entry,
				{ staff: [{ id: 2, role: "Story" }] },
				{ staff: [{ id: 2, role: "Art" }] },
			]
		)

		expect(scores).toEqual([2])
	})

	it("gives no score to entries without credited staff", () => {
		expect(
			authorAffinityScores([
				{ staff: undefined },
				{ staff: [{ id: 1, role: "Producer" }] },
			])
		).toEqual([0, 0])
	})
})

void describe("sortByAuthorAffinity", () => {
	const entry = (
		id: string,
		status: "COMPLETED" | "CURRENT" | "PLANNING",
		staffIds: number[]
	) => ({
		id,
		status,
		staff: staffIds.map((staffId) => ({ id: staffId, role: "Story" })),
	})

	it("orders the recommended band by score, highest first", () => {
		const sorted = sortByAuthorAffinity([
			entry("solo", "CURRENT", [9]),
			entry("unrelated", "CURRENT", [8]),
			entry("popular", "CURRENT", [1]),
			entry("popular too", "CURRENT", [1]),
		])

		// Staff 1 is on two entries, so those score 2 and lead; the entries
		// whose authors appear nowhere else score 1 and keep their order.
		expect(sorted.map((item) => item.id)).toEqual([
			"popular",
			"popular too",
			"solo",
			"unrelated",
		])
	})

	it("keeps the default order on ties and puts scoreless entries last", () => {
		const sorted = sortByAuthorAffinity(
			[
				{ ...CURRENT, id: "a", staff: [{ id: 1, role: "Story" }] },
				{ ...CURRENT, id: "b", staff: [{ id: 7, role: "Art" }] },
				{ ...CURRENT, id: "c", staff: [{ id: 1, role: "Art" }] },
			].map((item) => item)
		)

		// b shares nothing with the other two, so it keeps the default order at
		// the end while a and c (score 2 each) keep their relative order.
		expect(sorted.map((item) => item.id)).toEqual(["a", "c", "b"])
	})

	it("never recommends completed entries, even when their staff is shared", () => {
		const sorted = sortByAuthorAffinity([
			{ id: "done", status: "COMPLETED", staff: [{ id: 1, role: "Story" }] },
			{ id: "next", status: "PLANNING", staff: [{ id: 1, role: "Art" }] },
		])

		expect(sorted.map((item) => item.id)).toEqual(["next", "done"])
	})

	it("fails closed on a missing status", () => {
		const sorted = sortByAuthorAffinity([
			{ id: "unknown", status: undefined, staff: [{ id: 1, role: "Story" }] },
			{ id: "known", status: "CURRENT", staff: [{ id: 1, role: "Art" }] },
		])

		expect(sorted.map((item) => item.id)).toEqual(["known", "unknown"])
	})
})

void describe("relatedClusterSizes", () => {
	it("connects relations transitively through list entries", () => {
		// 1 - 2 - 4 form one chain, 3 hangs off 2, and 9 is not on the list.
		const sizes = relatedClusterSizes([
			{ mediaId: 1, status: "COMPLETED", relatedIds: [2, 9] },
			{ mediaId: 2, status: "CURRENT", relatedIds: [1, 3, 4] },
			{ mediaId: 3, status: "PLANNING", relatedIds: undefined },
			{ mediaId: 4, status: "PLANNING", relatedIds: [2] },
		])

		expect(sizes.get(1)).toBe(4)
		expect(sizes.get(3)).toBe(4)
		expect(sizes.get(4)).toBe(4)
	})

	it("keeps unrelated entries on their own", () => {
		const sizes = relatedClusterSizes([
			{ mediaId: 1, status: "CURRENT", relatedIds: [50, 51] },
			{ mediaId: 2, status: "CURRENT", relatedIds: undefined },
		])

		expect(sizes.get(1)).toBe(1)
		expect(sizes.get(2)).toBe(1)
	})
})

void describe("sortByRelatedEntries", () => {
	const entry = (
		id: string,
		mediaId: number,
		status: "COMPLETED" | "CURRENT" | "PLANNING",
		relatedIds: number[]
	) => ({ id, mediaId, status, relatedIds })

	it("puts entries from the best-covered franchise first", () => {
		const chain = [
			entry("one", 1, "PLANNING", [2]),
			entry("one again", 2, "CURRENT", [1]),
			entry("lonely", 8, "PLANNING", [99]),
		]
		const sorted = sortByRelatedEntries(chain)

		expect(sorted.map((item) => item.id)).toEqual([
			"one",
			"one again",
			"lonely",
		])
	})

	it("keeps the default order on ties and leaves completed entries behind", () => {
		const sorted = sortByRelatedEntries([
			entry("completed", 3, "COMPLETED", [4]),
			entry("first", 1, "PLANNING", [2]),
			entry("second", 2, "CURRENT", [1]),
			entry("fourth", 4, "CURRENT", [3]),
		])

		// 1-2 is one pair and 3-4 another; equal scores, so default order minus
		// the completed entry leads the band.
		expect(sorted.map((item) => item.id)).toEqual([
			"first",
			"second",
			"fourth",
			"completed",
		])
	})
})

void describe("sortRecommendedFirst", () => {
	it("puts recommended items first and preserves default order within bands", () => {
		const items = [
			{ id: 1, recommended: false },
			{ id: 2, recommended: true },
			{ id: 3, recommended: false },
			{ id: 4, recommended: true },
		]
		const sorted = sortRecommendedFirst(items, (i) => i.recommended)
		expect(sorted.map((i) => i.id)).toEqual([2, 4, 1, 3])
	})

	it("is stable when nothing is recommended", () => {
		const items = [1, 2, 3].map((id) => ({ id }))
		const sorted = sortRecommendedFirst(items, () => false)
		expect(sorted.map((i) => i.id)).toEqual([1, 2, 3])
	})
})

void describe("recommendationMode", () => {
	it("maps the two recommendation sort values to their modes", () => {
		expect(recommendationMode(MediaListSort.RecommendedAuthors)).toBe("authors")
		expect(recommendationMode(MediaListSort.RecommendedSequels)).toBe("sequels")
	})

	it("returns null for every other sort value, including missing ones", () => {
		expect(recommendationMode(MediaListSort.TitleEnglish)).toBeNull()
		expect(recommendationMode("MediaListSort.ScoreDesc")).toBeNull()
		expect(recommendationMode("")).toBeNull()
		expect(recommendationMode(null)).toBeNull()
		expect(recommendationMode(undefined)).toBeNull()
	})
})
