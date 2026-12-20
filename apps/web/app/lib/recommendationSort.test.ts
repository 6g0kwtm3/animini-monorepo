import { describe, expect, it } from "vitest"

import { MediaListSort } from "./MediaListSort"
import {
	authorAffinityScores,
	creditedStaffIds,
	isCreditedRole,
	isRecommendedSequel,
	recommendationMode,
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

	it("is an exact role match, not a token match", () => {
		expect(isCreditedRole("Story & Art")).toBe(false)
		expect(isCreditedRole("Original Story")).toBe(false)
		expect(isCreditedRole("Assistant Art")).toBe(false)
		expect(isCreditedRole("Art Director")).toBe(false)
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
	it("scores an entry by how many list entries credit its staff", () => {
		const scores = authorAffinityScores([
			{ status: "CURRENT", staff: [{ id: 1, role: "Story" }] },
			{ status: "CURRENT", staff: [{ id: 1, role: "Art" }] },
			{ status: "CURRENT", staff: [{ id: 2, role: "Story" }] },
			{ status: "CURRENT", staff: [{ id: 3, role: "Voice Actor" }] },
		])

		// staff 1 is on two entries, staff 2 and 3 on one each — and the voice
		// actor does not count at all.
		expect(scores).toEqual([2, 2, 1, 0])
	})

	it("adds up every credited staff member on an entry", () => {
		const scores = authorAffinityScores([
			{
				status: "CURRENT",
				staff: [
					{ id: 1, role: "Story" },
					{ id: 2, role: "Art" },
				],
			},
			{ status: "CURRENT", staff: [{ id: 1, role: "Story" }] },
		])

		// First entry: staff 1 twice over + staff 2 once = 3. Second: staff 1 twice = 2.
		expect(scores).toEqual([3, 2])
	})

	it("gives no score to entries without credited staff", () => {
		expect(
			authorAffinityScores([
				{ status: "CURRENT", staff: undefined },
				{ status: "CURRENT", staff: [{ id: 1, role: "Producer" }] },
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

void describe("isRecommendedSequel", () => {
	it("recommends an entry whose prequel is completed on the list", () => {
		expect(
			isRecommendedSequel({
				status: "PLANNING",
				sequelParentIds: [10],
				completedParentIds: new Set([10]),
			})
		).toBe(true)
	})

	it("does not recommend when the prequel is not completed or not listed", () => {
		expect(
			isRecommendedSequel({
				status: "PLANNING",
				sequelParentIds: [10],
				completedParentIds: new Set([11]),
			})
		).toBe(false)
		expect(
			isRecommendedSequel({
				status: "PLANNING",
				sequelParentIds: undefined,
				completedParentIds: new Set([10]),
			})
		).toBe(false)
	})

	it("excludes completed entries and entries with a missing status", () => {
		expect(
			isRecommendedSequel({
				status: "COMPLETED",
				sequelParentIds: [10],
				completedParentIds: new Set([10]),
			})
		).toBe(false)
		expect(
			isRecommendedSequel({
				status: undefined,
				sequelParentIds: [10],
				completedParentIds: new Set([10]),
			})
		).toBe(false)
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
