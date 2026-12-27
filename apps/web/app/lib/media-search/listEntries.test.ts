import { describe, expect, it, vi } from "vitest"

import { collectMatchableMedia } from "./listEntries"

// The `graphql` tags are relay-compiler Babel macros: at test runtime (no app
// Vite config) they throw. The route module's graph spreads them from both
// react-relay (the route) and relay-runtime (entry components). Stub them to
// inert nodes so importing the graph does not throw; matchable.ts's
// readInlineData only needs the InlineDataFragment node shape, which the
// react-relay stub provides.
vi.mock("react-relay", async (importOriginal) => {
	const actual = await importOriginal<typeof import("react-relay")>()
	return {
		...actual,
		default: {
			...(actual as { default?: object }).default,
			graphql: () => ({
				kind: "InlineDataFragment",
				name: "MediaListSearch_media",
			}),
		},
	}
})
vi.mock("relay-runtime", async (importOriginal) => {
	const actual = await importOriginal<typeof import("relay-runtime")>()
	return { ...actual, graphql: () => ({ kind: "Fragment", name: "stub" }) }
})

type EntriesData = Parameters<typeof collectMatchableMedia>[0]

function mediaNode(
	id: string,
	overrides: Record<string, unknown> = {}
): Record<string, unknown> {
	return {
		id,
		// The relay reader stores inline-data fragment payloads under
		// `__fragments`, keyed by the fragment name (readInlineData reads them
		// back out).
		MediaListSearch_media: {
			__fragments: {
				MediaListSearch_media: {
					title: {
						userPreferred: `Media ${id}`,
						native: null,
						english: null,
						romaji: null,
					},
					synonyms: null,
					tags: [{ name: "ACTION" }],
					matchStaff: {
						edges: [
							{
								node: {
									name: { userPreferred: "Hoodboi", full: null, native: null },
								},
							},
						],
					},
				},
			},
		},
		...overrides,
	}
}

function entriesData(lists: unknown[]): EntriesData {
	return { MediaListCollection: { lists } } as unknown as EntriesData
}

void describe("collectMatchableMedia", () => {
	it("collects the match set from every entry's media", () => {
		const collected = collectMatchableMedia(
			entriesData([
				{
					entries: [
						{ id: "1", media: mediaNode("m1") },
						{ id: "2", media: mediaNode("m2") },
					],
				},
				{ entries: [{ id: "3", media: mediaNode("m3") }] },
			])
		)
		expect(collected).toHaveLength(3)
		expect(collected[0]?.tags).toEqual([{ name: "ACTION" }])
		expect(collected[0]?.staff).toEqual([
			{ name: { userPreferred: "Hoodboi", full: null, native: null } },
		])
	})

	it("includes relation media — the same rows the matcher sees", () => {
		const collected = collectMatchableMedia(
			entriesData([
				{
					entries: [
						{
							id: "1",
							media: mediaNode("m1", {
								relations: {
									edges: [
										{ id: "r1", relationType: 2, node: mediaNode("rel1") },
										{ id: "r2", relationType: null, node: null },
									],
								},
							}),
						},
					],
				},
			])
		)
		expect(collected).toHaveLength(2)
		expect(collected.map((media) => media.title?.userPreferred)).toEqual([
			"Media m1",
			"Media rel1",
		])
	})

	it("skips null entries, media and relation edges", () => {
		const collected = collectMatchableMedia(
			entriesData([
				{
					entries: [
						null,
						{ id: "1", media: null },
						{
							id: "2",
							media: mediaNode("m2", { relations: { edges: [null] } }),
						},
					],
				},
				{ entries: null },
			])
		)
		expect(collected).toHaveLength(1)
		expect(collected[0]?.title?.userPreferred).toBe("Media m2")
	})
})
