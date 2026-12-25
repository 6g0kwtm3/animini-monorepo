import { numberToString } from "@animedes/components/numberToString"
import { expect } from "@playwright/test"
import { HttpResponse } from "msw"

import { CANARY_ID, SuccessHandler, test } from "./fixtures"
import { FeedPage } from "./pages/IndexPage"
import { TypelistPage } from "./pages/TypelistPage"

import type { Locator, Page } from "@playwright/test"
import type {
	AddToListMutation$rawResponse,
	AddToListMutation$variables,
} from "~/gql/AddToListMutation.graphql"
import type {
	routeNavQuery$rawResponse,
	routeNavQuery$variables,
} from "~/gql/routeNavQuery.graphql"
import type {
	routeNavUserListEntriesQuery$rawResponse,
	routeNavUserListEntriesQuery$variables,
} from "~/gql/routeNavUserListEntriesQuery.graphql"
import type {
	routeNavUserQuery$rawResponse,
	routeNavUserQuery$variables,
} from "~/gql/routeNavUserQuery.graphql"
import type {
	SyncMediaMutation$rawResponse,
	SyncMediaMutation$variables,
} from "~/gql/SyncMediaMutation.graphql"
// test.use({ storageState: "playwright/.auth/user.json" })

class UserPage {
	animeList: Locator
	mangaList: Locator
	private constructor(page: Page) {
		this.animeList = page
			.getByRole("main")
			.getByRole("tab", { name: "Anime list" })
		this.mangaList = page
			.getByRole("main")
			.getByRole("tab", { name: "Manga list" })
	}
	static new(page: Page) {
		return new UserPage(page)
	}
}
import { anilist, CANARY_NAME } from "./fixtures"
const Viewer = { id: CANARY_ID, name: CANARY_NAME }
const AddToListMutationSuccess = anilist.mutation<
	AddToListMutation$rawResponse,
	AddToListMutation$variables
>("AddToListMutation", ({ variables }) =>
	HttpResponse.json({
		data: {
			SaveMediaListEntry: {
				__typename: "MediaList",
				status: variables.status,
				id: numberToString(variables.mediaId),
				completedAt: null,
				private: variables.private,
				progress: 0,
				score: 2,
				startedAt: { day: 1, month: 2, year: 3 },
				media: {
					id: numberToString(variables.mediaId),
					title: {
						userPreferred: "Contained media title",
						native: null,
						english: null,
						romaji: null,
					},
					synonyms: [],
					tags: [],
					matchStaff: { edges: [] },
					type: "MANGA",
					status: "FINISHED",
					nextAiringEpisode: null,
					duration: null,
					relations: {
						edges: [
							{
								id: 200,
								relationType: "COMPILATION",
								node: {
									id: "1",
									title: {
										userPreferred: "Media title",
										native: null,
										english: null,
										romaji: null,
									},
									synonyms: [],
									tags: [],
									matchStaff: { edges: [] },
									status: "FINISHED",
									coverImage: { color: null, large: null, medium: null },
								},
							},
						],
					},
					episodes: null,
					coverImage: { color: null, large: null, medium: null },
					chapters: 1,
				},
			},
		},
	})
)

const SyncMediaMutationSuccess = anilist.mutation<
	SyncMediaMutation$rawResponse,
	SyncMediaMutation$variables
>("SyncMediaMutation", ({ variables }) =>
	HttpResponse.json({
		data: {
			SaveMediaListEntry: {
				__typename: "MediaList",
				status: variables.status,
				id: numberToString(variables.mediaId),
				completedAt: variables.completedAt && {
					day: variables.completedAt.day,
					month: variables.completedAt.month,
					year: variables.completedAt.year,
				},
				private: variables.private,
				progress: 1,
				score: 2,
				startedAt: variables.startedAt && {
					day: variables.startedAt.day,
					month: variables.startedAt.month,
					year: variables.startedAt.year,
				},
				media: {
					id: numberToString(variables.mediaId),
					title: {
						userPreferred: "Contained media title",
						native: null,
						english: null,
						romaji: null,
					},
					synonyms: [],
					tags: [],
					matchStaff: { edges: [] },
					type: "MANGA",
					status: "FINISHED",
					nextAiringEpisode: null,
					duration: null,
					relations: {
						edges: [
							{
								id: 200,
								relationType: "COMPILATION",
								node: {
									id: "1",
									title: {
										userPreferred: "Media title",
										native: null,
										english: null,
										romaji: null,
									},
									synonyms: [],
									tags: [],
									matchStaff: { edges: [] },
									status: "FINISHED",
									coverImage: { color: null, large: null, medium: null },
								},
							},
						],
					},
					episodes: null,
					coverImage: { color: null, large: null, medium: null },
					chapters: 1,
				},
			},
		},
	})
)

const handlers = [
	anilist.query<
		routeNavUserListEntriesQuery$rawResponse,
		routeNavUserListEntriesQuery$variables
	>("routeNavUserListEntriesQuery", () =>
		HttpResponse.json({
			data: {
				MediaListCollection: {
					__typename: "MediaListCollection",
					lists: [
						{
							__typename: "MediaListGroup",
							status: "COMPLETED",
							name: "List",
							entries: [
								{
									__typename: "MediaList",
									status: "COMPLETED",
									id: "1",
									completedAt: { day: 0, month: 1, year: 2 },
									private: true,
									progress: 12,
									score: 2,
									startedAt: { day: 1, month: 2, year: 3 },
									media: {
										id: "1",
										title: {
											userPreferred: "Media title",
											native: null,
											english: null,
											romaji: null,
										},
										synonyms: [],
										tags: [],
										matchStaff: { edges: [] },
										type: "MANGA",
										status: "FINISHED",
										nextAiringEpisode: null,
										duration: null,
										relations: {
											edges: [
												{
													id: 100,
													relationType: "CONTAINS",
													node: {
														id: "2",
														title: {
															userPreferred: "Contained media title",
															native: null,
															english: null,
															romaji: null,
														},
														synonyms: [],
														tags: [],
														matchStaff: { edges: [] },
														status: "FINISHED",
														coverImage: {
															color: null,
															large: null,
															medium: null,
														},
													},
												},
											],
										},
										episodes: null,
										coverImage: { color: null, large: null, medium: null },
										chapters: 12,
									},
								},
								{
									__typename: "MediaList",
									status: "CURRENT",
									id: "3",
									completedAt: null,
									private: false,
									progress: 1,
									score: 0,
									startedAt: { day: 1, month: 2, year: 3 },
									media: {
										id: "3",
										title: {
											userPreferred: "Another media title",
											native: null,
											english: null,
											romaji: null,
										},
										synonyms: [],
										tags: [],
										matchStaff: { edges: [] },
										type: "MANGA",
										status: "FINISHED",
										nextAiringEpisode: null,
										duration: null,
										relations: null,
										episodes: null,
										coverImage: { color: null, large: null, medium: null },
										chapters: 3,
									},
								},
							],
						},
					],
				},
			},
		})
	),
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
	// The nav route loader re-runs on navigations (e.g. a search submit that
	// changes ?q). Without this handler the mock schema mints a random UUID for
	// Viewer.id, repointing root's Viewer to a record with no `name` — which
	// makes routeNavUserQuery's Viewer.name read fail and collapses the page
	// into an error boundary. Keep Viewer's id consistent with the canary user.
	anilist.query<routeNavQuery$rawResponse, routeNavQuery$variables>(
		"routeNavQuery",
		() =>
			HttpResponse.json({
				data: {
					Viewer: { id: numberToString(Viewer.id), unreadNotificationCount: 0 },
				},
			})
	),
	SuccessHandler,
]

// test.fixme(true, "fix main page")

test("fullscreen anime list", async ({
	newPage,
	isMobile,
	isElectron,
	worker,
	login,
}) => {
	test.skip(isMobile || isElectron)
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()

	const indexPage = await FeedPage.new(page)
	// when
	await indexPage.nav.animeList.click()
	// then
	await TypelistPage.new(page)
})

test("fullscreen manga list", async ({
	worker,
	newPage,
	isMobile,
	isElectron,
	login,
}) => {
	test.skip(isMobile || isElectron)
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	// when
	await indexPage.nav.mangaList.click()
	// then
	await TypelistPage.new(page)
})

test("anime list", async ({ worker, newPage, login }) => {
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	await indexPage.nav.profile.click()
	const userpage = UserPage.new(page)
	// when
	await userpage.animeList.click()
	// then
	await TypelistPage.new(page)
})

test("manga list", async ({ worker, newPage, login }) => {
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	await indexPage.nav.profile.click()
	const userpage = UserPage.new(page)
	// when
	await userpage.mangaList.click()
	// then
	await TypelistPage.new(page)
})

test("add to list", async ({ worker, newPage, login }) => {
	worker.use(AddToListMutationSuccess, ...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	await indexPage.nav.profile.click()
	const userpage = UserPage.new(page)
	await userpage.mangaList.click()
	const typelist = await TypelistPage.new(page)
	const containedEntry = typelist.entry(/Contained media title/)
	// when
	await containedEntry.addToList.click()
	// then
	await expect(containedEntry.progress).toHaveText(/0/)
	await expect(containedEntry.privateBadge).toBeAttached()
})

test("sync media", async ({ worker, newPage, login }) => {
	worker.use(SyncMediaMutationSuccess, ...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	await indexPage.nav.profile.click()
	const userpage = UserPage.new(page)
	await userpage.mangaList.click()
	const typelist = await TypelistPage.new(page)
	const entry = typelist.entry(/Media title/)
	const containedEntry = typelist.entry(/Contained media title/)
	// when
	await entry.sync.click()
	// then
	await expect(containedEntry.progress).toHaveText(/1/)
	await expect(containedEntry.privateBadge).toBeAttached()
})
// Regression for ANIMEDES-206: switching between the media-list tabs used to
// dispose the still-mounted parent route's query refs, collapsing the page into
// the error boundary. Several user-route navigations in a row, no search.
test("media-list tab switches keep the page out of the error boundary", async ({
	worker,
	newPage,
	login,
}) => {
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	await indexPage.nav.profile.click()
	const userpage = UserPage.new(page)
	// when: switch between the media-list tabs several times in a row
	await userpage.mangaList.click()
	await TypelistPage.new(page)
	await userpage.animeList.click()
	await TypelistPage.new(page)
	await userpage.mangaList.click()
	// then: the page never collapsed into an error boundary
	await TypelistPage.new(page)
	await expect(page.getByText("Something went wrong.")).toHaveCount(0)
})

test("search filters the selected tab", async ({ worker, newPage, login }) => {
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	await indexPage.nav.profile.click()
	const userpage = UserPage.new(page)
	await userpage.mangaList.click()
	const typelist = await TypelistPage.new(page)
	const item = (title: RegExp) =>
		page.getByTestId("media-list-item").filter({ has: page.getByText(title) })
	// when
	await typelist.search.fill("contained")
	// then
	await expect(item(/Contained media title/)).toBeVisible()
	await expect(item(/Another media title/)).toHaveCount(0)
	await expect(page.getByText("1 of 2")).toBeVisible()
	await expect(page).toHaveURL(/q=contained/)
	// when
	await typelist.search.fill("")
	// then
	await expect(item(/Another media title/)).toBeVisible()
	await expect(page.getByText("1 of 2")).toHaveCount(0)
	// when
	await typelist.search.fill("-contained")
	// then
	await expect(item(/Contained media title/)).toHaveCount(0)
	await expect(item(/Another media title/)).toBeVisible()
	await expect(page.getByText("1 of 2")).toBeVisible()
})

test("search hides every entry when nothing matches", async ({
	worker,
	newPage,
	login,
}) => {
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()
	const indexPage = await FeedPage.new(page)
	await indexPage.nav.profile.click()
	const userpage = UserPage.new(page)
	await userpage.mangaList.click()
	const typelist = await TypelistPage.new(page)
	// when
	await typelist.search.fill("no such title")
	// then
	await expect(page.getByTestId("media-list-item")).toHaveCount(0)
	await expect(page.getByText("0 of 2")).toBeVisible()
})

test("search deep link filters the list on load", async ({
	worker,
	newPage,
	login,
	goto,
}) => {
	worker.use(...handlers)
	await login(Viewer)
	await using page = await newPage()
	// when
	await goto(page, `/user/${Viewer.name}/mangalist?q=contained`)
	await TypelistPage.new(page)
	const item = (title: RegExp) =>
		page.getByTestId("media-list-item").filter({ has: page.getByText(title) })
	// then
	await expect(item(/Contained media title/)).toBeVisible()
	await expect(item(/Another media title/)).toHaveCount(0)
	await expect(page.getByText("1 of 2")).toBeVisible()
})
