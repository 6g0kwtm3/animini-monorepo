import { describe, expect, it, vi } from "vitest"

import { collectMatchableMedia } from "./collectMatchableMedia"

import type {
	ListEntriesData,
	ListGroup,
	ListMediaNode,
} from "./collectMatchableMedia"
import type {
	MediaListSearch_media$data,
	MediaListSearch_media$key,
} from "~/gql/MediaListSearch_media.graphql"

// The `graphql` tags are relay-compiler Babel macros: at test runtime (no app
// Vite config) they throw. The route module's graph spreads them from both
// react-relay (the route) and relay-runtime (entry components). Stub them to
// inert nodes so importing the graph does not throw; toMatchable's
// readInlineData only needs the InlineDataFragment node shape, which the
// react-relay stub provides. Every runtime use of react-relay's default
// export in that graph destructures `graphql`, so the stub default carries
// only that.
vi.mock("react-relay", async (importOriginal) => {
	const actual = await importOriginal<typeof import("react-relay")>()
	return {
		...actual,
		default: {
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

function mediaNode(
	id: string,
	overrides: Partial<ListMediaNode> = {}
): ListMediaNode {
	// The relay reader stores inline-data fragment payloads under
	// `__fragments`, keyed by the fragment name (readInlineData reads them
	// back out); the ref still carries the ` $fragmentSpreads` marker the
	// generated `$key` type requires.
	const searchRef: MediaListSearch_media$key & {
		__fragments: { MediaListSearch_media: MediaListSearch_media$data }
	} = {
		" $fragmentSpreads": { MediaListSearch_media: true },
		__fragments: {
			MediaListSearch_media: {
				" $fragmentType": "MediaListSearch_media",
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
	}
	return { MediaListSearch_media: searchRef, ...overrides }
}

function entriesData(
	lists: readonly (ListGroup | null | undefined)[]
): ListEntriesData {
	return { MediaListCollection: { lists } }
}

void describe("collectMatchableMedia", () => {
	it("collects the match set from every entry's media", () => {
		const collected = collectMatchableMedia(
			entriesData([
				{ entries: [{ media: mediaNode("m1") }, { media: mediaNode("m2") }] },
				{ entries: [{ media: mediaNode("m3") }] },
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
							media: mediaNode("m1", {
								relations: {
									edges: [{ node: mediaNode("rel1") }, { node: null }],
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
						{ media: null },
						{ media: mediaNode("m2", { relations: { edges: [null] } }) },
					],
				},
				{ entries: null },
			])
		)
		expect(collected).toHaveLength(1)
		expect(collected[0]?.title?.userPreferred).toBe("Media m2")
	})
})
