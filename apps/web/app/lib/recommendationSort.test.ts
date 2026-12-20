import { describe, expect, it } from "vitest"

import { MediaListSort } from "./MediaListSort"
import {
	isAuthorLikeRole,
	isRecommended,
	recommendationMode,
	sortRecommendedFirst,
} from "./recommendationSort"

void describe("isAuthorLikeRole", () => {
	it("matches author-like tokens case-insensitively as substrings", () => {
		expect(isAuthorLikeRole("Story & Manga Artist")).toBe(true)
		expect(isAuthorLikeRole("author")).toBe(true)
		expect(isAuthorLikeRole("Story Artist")).toBe(true)
		expect(isAuthorLikeRole("WRITER")).toBe(true)
		expect(isAuthorLikeRole("scenario")).toBe(true)
		expect(isAuthorLikeRole("illustrator")).toBe(true)
		expect(isAuthorLikeRole("script")).toBe(true)
	})

	it("does not match non-author roles", () => {
		expect(isAuthorLikeRole("Voice Actor")).toBe(false)
		expect(isAuthorLikeRole("Studio")).toBe(false)
		expect(isAuthorLikeRole("Original Voice Acting")).toBe(false)
	})

	it("fails closed on empty or missing roles", () => {
		expect(isAuthorLikeRole("")).toBe(false)
		expect(isAuthorLikeRole("   ")).toBe(false)
		expect(isAuthorLikeRole(null)).toBe(false)
		expect(isAuthorLikeRole(undefined)).toBe(false)
	})
})

void describe("author band", () => {
	it("recommends an incomplete entry with an author-like favourite staff match", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [
						{ id: 11, role: "Story" },
						{ id: 22, role: "Story" },
					],
					favouriteAuthorIds: new Set([22]),
					sequelParentIds: [],
					completedParentIds: new Set(),
				},
				"authors"
			)
		).toBe(true)
	})

	it("does not recommend an incomplete entry with no favourite-author match", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [
						{ id: 11, role: "Story" },
						{ id: 22, role: "Story" },
					],
					favouriteAuthorIds: new Set([33]),
					sequelParentIds: [],
					completedParentIds: new Set(),
				},
				"authors"
			)
		).toBe(false)
	})

	it("excludes completed entries even with a favourite-author match", () => {
		expect(
			isRecommended(
				{
					status: "COMPLETED",
					staff: [
						{ id: 11, role: "Story" },
						{ id: 22, role: "Story" },
					],
					favouriteAuthorIds: new Set([22]),
					sequelParentIds: [],
					completedParentIds: new Set(),
				},
				"authors"
			)
		).toBe(false)
	})

	it("fails closed when status is missing, even with a favourite-author match", () => {
		expect(
			isRecommended(
				{
					status: undefined,
					staff: [{ id: 22, role: "Story" }],
					favouriteAuthorIds: new Set([22]),
					sequelParentIds: [],
					completedParentIds: new Set(),
				},
				"authors"
			)
		).toBe(false)
	})

	it("fails closed when staff data is missing", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: undefined,
					favouriteAuthorIds: new Set([22]),
					sequelParentIds: [],
					completedParentIds: new Set(),
				},
				"authors"
			)
		).toBe(false)
	})

	it("does not recommend a favourite staff member whose role is not author-like on the entry", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [
						{ id: 11, role: "Story" },
						{ id: 22, role: "Voice Actor" },
					],
					favouriteAuthorIds: new Set([22]),
					sequelParentIds: [],
					completedParentIds: new Set(),
				},
				"authors"
			)
		).toBe(false)
	})

	it("does not recommend a favourite staff member with a missing role on the entry", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [{ id: 22, role: null }],
					favouriteAuthorIds: new Set([22]),
					sequelParentIds: [],
					completedParentIds: new Set(),
				},
				"authors"
			)
		).toBe(false)
	})
})

void describe("sequel band", () => {
	it("recommends an incomplete entry that is a SEQUEL of a completed entry", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [],
					favouriteAuthorIds: new Set(),
					sequelParentIds: [100],
					completedParentIds: new Set([100]),
				},
				"sequels"
			)
		).toBe(true)
	})

	it("recommends a multi-parent entry when at least one parent is completed", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [],
					favouriteAuthorIds: new Set(),
					sequelParentIds: [100, 200],
					completedParentIds: new Set([200]),
				},
				"sequels"
			)
		).toBe(true)
	})

	it("does not recommend an incomplete entry whose parents are not completed", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [],
					favouriteAuthorIds: new Set(),
					sequelParentIds: [100, 200],
					completedParentIds: new Set([300]),
				},
				"sequels"
			)
		).toBe(false)
	})

	it("excludes a completed sequel entry", () => {
		expect(
			isRecommended(
				{
					status: "COMPLETED",
					staff: [],
					favouriteAuthorIds: new Set(),
					sequelParentIds: [100],
					completedParentIds: new Set([100]),
				},
				"sequels"
			)
		).toBe(false)
	})

	it("fails closed when relations are missing", () => {
		expect(
			isRecommended(
				{
					status: "CURRENT",
					staff: [],
					favouriteAuthorIds: new Set(),
					sequelParentIds: undefined,
					completedParentIds: new Set([100]),
				},
				"sequels"
			)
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

	it("is stable when everything is recommended", () => {
		const items = [1, 2, 3].map((id) => ({ id }))
		const sorted = sortRecommendedFirst(items, () => true)
		expect(sorted.map((i) => i.id)).toEqual([1, 2, 3])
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
