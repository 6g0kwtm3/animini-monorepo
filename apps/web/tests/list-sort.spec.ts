import { numberToString } from "@animedes/components/numberToString"
import { expect } from "@playwright/test"
import { HttpResponse } from "msw"

import {
	anilist,
	CANARY_ID,
	CANARY_NAME,
	SuccessHandler,
	test,
} from "./fixtures"

import type { Page } from "@playwright/test"
import type {
	routeNavUserListEntriesQuery$rawResponse,
	routeNavUserListEntriesQuery$variables,
} from "~/gql/routeNavUserListEntriesQuery.graphql"
import type {
	routeNavUserQuery$rawResponse,
	routeNavUserQuery$variables,
} from "~/gql/routeNavUserQuery.graphql"

const Viewer = { id: CANARY_ID, name: CANARY_NAME }

/** Credited on four list entries, so it carries every entry it works on. */
const SHARED_AUTHOR = "900"
/** Credited on a single entry. */
const SOLO_AUTHOR = "950"

const DEFAULT_ORDER = [
	"Prequel done",
	"Unrelated work",
	"Sequel work",
	"Shared author work",
	"Voice acted work",
	"Shared author finished",
	"Solo author work",
	"Series work",
]

const media = (
	id: string,
	title: string,
	extra: {
		english?: string
		relations?: null | {
			edges: readonly {
				id: number
				node: { id: string; title: { userPreferred: string } }
				relationType: "PREQUEL"
			}[]
		}
		staff?: null | { edges: readonly { node: { id: string }; role: string }[] }
	}
) => ({
	id,
	title: { english: extra.english ?? null, userPreferred: title },
	type: "MANGA" as const,
	status: "FINISHED" as const,
	nextAiringEpisode: null,
	duration: 20,
	episodes: null,
	chapters: 12,
	coverImage: { color: null, large: null, medium: null },
	relations: extra.relations
		? {
				edges: extra.relations.edges.map((edge) => ({
					...edge,
					node: {
						...edge.node,
						type: "MANGA" as const,
						status: "FINISHED" as const,
						coverImage: { color: null, large: null, medium: null },
					},
				})),
			}
		: null,
	staff: extra.staff ?? null,
})

const entry = (
	id: string,
	status: "COMPLETED" | "CURRENT" | "PLANNING",
	mediaData: ReturnType<typeof media>
) => ({
	__typename: "MediaList" as const,
	id,
	status,
	private: false,
	progress: status === "COMPLETED" ? 12 : status === "CURRENT" ? 3 : 0,
	score: 2,
	startedAt: status === "PLANNING" ? null : { day: 1, month: 2, year: 3 },
	completedAt: status === "COMPLETED" ? { day: 1, month: 2, year: 3 } : null,
	media: mediaData,
})

/**
 * One manga list. The shared author is credited (Story/Art) on four entries —
 * one completed, and one whose sequel is planned on the list — while the same
 * person only does voice work on a fifth. A second author works on one entry.
 */
const listData = () => ({
	data: {
		MediaListCollection: {
			__typename: "MediaListCollection" as const,
			lists: [
				{
					__typename: "MediaListGroup" as const,
					status: "COMPLETED" as const,
					name: "All",
					entries: [
						entry(
							"1",
							"COMPLETED",
							media("10", "Prequel done", {
								staff: {
									edges: [{ node: { id: SHARED_AUTHOR }, role: "Story" }],
								},
							})
						),
						entry(
							"2",
							"CURRENT",
							media("20", "Unrelated work", { english: "Zzz unrelated" })
						),
						entry(
							"3",
							"PLANNING",
							media("30", "Sequel work", {
								relations: {
									edges: [
										{
											id: 3010,
											relationType: "PREQUEL",
											node: {
												id: "10",
												title: { userPreferred: "Prequel done" },
											},
										},
									],
								},
								staff: {
									edges: [{ node: { id: SHARED_AUTHOR }, role: "Art" }],
								},
							})
						),
						entry(
							"4",
							"CURRENT",
							media("40", "Shared author work", {
								staff: {
									edges: [{ node: { id: SHARED_AUTHOR }, role: "Story" }],
								},
							})
						),
						entry(
							"5",
							"CURRENT",
							media("50", "Voice acted work", {
								staff: {
									edges: [{ node: { id: SHARED_AUTHOR }, role: "Voice Actor" }],
								},
							})
						),
						entry(
							"6",
							"COMPLETED",
							media("60", "Shared author finished", {
								staff: {
									edges: [{ node: { id: SHARED_AUTHOR }, role: "Story" }],
								},
							})
						),
						entry(
							"7",
							"CURRENT",
							media("70", "Solo author work", {
								english: "Aaa solo",
								staff: {
									edges: [{ node: { id: SOLO_AUTHOR }, role: "Story" }],
								},
							})
						),
						entry(
							"8",
							"PLANNING",
							media("80", "Series work", {
								relations: {
									edges: [
										{
											id: 8060,
											relationType: "PREQUEL",
											node: {
												id: "60",
												title: { userPreferred: "Shared author finished" },
											},
										},
										{
											id: 8070,
											relationType: "PREQUEL",
											node: {
												id: "70",
												title: { userPreferred: "Solo author work" },
											},
										},
									],
								},
							})
						),
					],
				},
			],
		},
	},
})

const handlersFor = (requested: boolean[]) => [
	anilist.query<
		routeNavUserListEntriesQuery$rawResponse,
		routeNavUserListEntriesQuery$variables
	>("routeNavUserListEntriesQuery", ({ variables }) => {
		void requested.push(variables.withRecommendations)
		return HttpResponse.json(listData())
	}),
	anilist.query<routeNavUserQuery$rawResponse, routeNavUserQuery$variables>(
		"routeNavUserQuery",
		() =>
			HttpResponse.json({
				data: {
					Viewer: { id: numberToString(Viewer.id), name: Viewer.name },
					user: {
						id: numberToString(Viewer.id),
						name: Viewer.name,
						avatar: null,
						bannerImage: null,
						isFollowing: null,
						options: null,
					},
				},
			})
	),
	anilist.query("routeNavQuery", () =>
		HttpResponse.json({
			data: {
				Viewer: { id: numberToString(Viewer.id), unreadNotificationCount: 0 },
			},
		})
	),
	SuccessHandler,
]

const mangaList = `/user/${CANARY_NAME}/mangalist`

/** Opens the sort sheet from the app bar and waits for its options. */
const openSortSheet = async (page: Page) => {
	await page.getByRole("link", { name: "Sort" }).first().click()
	await expect(page.getByText("Default order")).toBeVisible()
}

const pickSort = async (page: Page, label: string) => {
	await openSortSheet(page)
	await page.getByText(label).click()
}

/** Titles of the rendered list rows, in the order the user sees them. */
const visibleTitles = async (page: Page) => {
	const texts = await page.getByTestId("media-list-item").allTextContents()
	return texts.map(
		(text) => DEFAULT_ORDER.find((title) => text.includes(title)) ?? text
	)
}

test("keeps the list in its default order without a sort", async ({
	worker,
	newPage,
	login,
	goto,
}) => {
	worker.use(...handlersFor([]))
	await login(Viewer)
	await using page = await newPage()

	await goto(page, mangaList)

	await expect.poll(() => visibleTitles(page)).toEqual(DEFAULT_ORDER)
})

test("favourite-authors sort puts entries whose authors recur first", async ({
	worker,
	newPage,
	login,
	goto,
}) => {
	worker.use(...handlersFor([]))
	await login(Viewer)
	await using page = await newPage()

	await goto(page, mangaList)
	await pickSort(page, "Favourite authors")

	await expect(page).toHaveURL(/sort=MediaSort\.RecommendedAuthors/)
	// Entries by the author credited on three *other* list entries lead, in
	// default order. The entry where that person only does voice work does not
	// move, the completed one stays out of the band, and the author who appears
	// on nothing else scores nothing.
	await expect
		.poll(() => visibleTitles(page))
		.toEqual([
			"Sequel work",
			"Shared author work",
			"Prequel done",
			"Unrelated work",
			"Voice acted work",
			"Shared author finished",
			"Solo author work",
			"Series work",
		])
})

test("sequels sort puts a sequel of a completed entry first", async ({
	worker,
	newPage,
	login,
	goto,
}) => {
	worker.use(...handlersFor([]))
	await login(Viewer)
	await using page = await newPage()

	await goto(page, mangaList)
	await pickSort(page, "Sequels")

	await expect(page).toHaveURL(/sort=MediaSort\.RecommendedSequels/)
	await expect
		.poll(() => visibleTitles(page))
		.toEqual([
			"Solo author work",
			"Series work",
			"Sequel work",
			"Prequel done",
			"Unrelated work",
			"Shared author work",
			"Voice acted work",
			"Shared author finished",
		])
})

test("title sort compares English titles", async ({
	worker,
	newPage,
	login,
	goto,
}) => {
	worker.use(...handlersFor([]))
	await login(Viewer)
	await using page = await newPage()

	// Only two entries carry an English title, and both land in the order that
	// title asks for rather than the one their preferred title would give.
	await goto(page, `${mangaList}?sort=MediaSort.TitleEnglish`)

	await expect
		.poll(() => visibleTitles(page))
		.toEqual([
			"Solo author work",
			"Prequel done",
			"Sequel work",
			"Series work",
			"Shared author finished",
			"Shared author work",
			"Voice acted work",
			"Unrelated work",
		])
})

test("stacks a second sort as the tie-breaker of the first", async ({
	worker,
	newPage,
	login,
	goto,
}) => {
	worker.use(...handlersFor([]))
	await login(Viewer)
	await using page = await newPage()

	await goto(page, mangaList)
	await openSortSheet(page)

	// The sheet applies the sorts in the order they are picked, and numbers
	// each one to say which decides first.
	await page.getByText("Favourite authors").click()
	await page.getByText("Last Added").click()

	await expect(page).toHaveURL(
		/sort=MediaSort\.RecommendedAuthors&sort=MediaSort\.IdDesc/
	)
	// Options keep their sheet order, so "Last Added" sits above "Favourite
	// authors" while carrying the lower priority number.
	await expect(page.getByTestId("sort-position")).toHaveText(["2", "1"])

	await page.getByRole("link", { name: "Done", exact: true }).click()

	// Both shared-author entries score alike, so the entry added last leads;
	// everything the first sort leaves unscored falls in by entry id.
	await expect
		.poll(() => visibleTitles(page))
		.toEqual([
			"Shared author work",
			"Sequel work",
			"Series work",
			"Solo author work",
			"Shared author finished",
			"Voice acted work",
			"Unrelated work",
			"Prequel done",
		])
})

test("asks for recommendation data only when a recommendation sort is selected", async ({
	worker,
	newPage,
	login,
	goto,
}) => {
	const requested: boolean[] = []
	worker.use(...handlersFor(requested))
	await login(Viewer)
	await using page = await newPage()

	await goto(page, mangaList)
	await expect.poll(() => visibleTitles(page)).toEqual(DEFAULT_ORDER)
	expect(requested.every((withRecommendations) => !withRecommendations)).toBe(
		true
	)

	await pickSort(page, "Favourite authors")

	await expect
		.poll(() => requested.some((withRecommendations) => withRecommendations))
		.toBe(true)
})
