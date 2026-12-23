import { expect } from "@playwright/test"
import { HttpResponse } from "msw"

import {
	anilist,
	CANARY_ID,
	CANARY_NAME,
	SuccessHandler,
	test,
} from "./fixtures"
import { StaffPage } from "./pages/StaffPage"

import type { Locator } from "@playwright/test"

type MediaType = "ANIME" | "MANGA"

const VIEWER = { id: CANARY_ID, name: CANARY_NAME }

const STAFF_ID = 7
const STAFF_NAME = "Hayao Miyazaki"

const FRIEREN = { id: 1, popularity: 100, title: "Sousou no Frieren" }
const BERSERK = { id: 2, popularity: 50, title: "Berserk" }
const MONONOKE = { id: 3, popularity: 10, title: "Mononoke Hime" }

/** A real image, without reaching for the network. */
const COVER =
	"data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"

const STAFF = {
	id: String(STAFF_ID),
	name: { full: STAFF_NAME, native: "宮崎駿" },
	image: { large: COVER },
	languageV2: "Japanese",
	primaryOccupations: ["Director"],
}

interface CreditArgs {
	id: number
	onList?: boolean
	popularity: number
	title: string
	type: MediaType
}

function media(type: MediaType, id: number) {
	return {
		id: String(id),
		type,
		status: "FINISHED",
		episodes: 12,
		chapters: null,
		duration: 24,
		nextAiringEpisode: null,
	}
}

function entry(mediaId: number, type: MediaType, isPrivate: boolean) {
	return {
		id: `9${mediaId}`,
		private: isPrivate,
		progress: 0,
		score: 0,
		status: "PLANNING",
		media: media(type, mediaId),
	}
}

function credit({ id, onList, popularity, title, type }: CreditArgs) {
	return {
		id: String(id),
		type,
		popularity,
		status: "FINISHED",
		episodes: 12,
		chapters: null,
		nextAiringEpisode: null,
		title: { userPreferred: title },
		coverImage: { color: null, extraLarge: COVER, large: COVER, medium: COVER },
		mediaListEntry: onList === true ? entry(id, type, false) : null,
	}
}

const PRODUCTION_PAGES = [
	// Frieren is already tracked, so no button may be offered for it.
	[
		credit({ ...FRIEREN, type: "ANIME", onList: true }),
		credit({ ...BERSERK, type: "MANGA" }),
	],
	[credit({ ...MONONOKE, type: "ANIME" })],
]

// Mononoke is also a voice credit, so it must appear once with both roles.
const VOICE_PAGES = [[credit({ ...MONONOKE, type: "ANIME" })]]

interface MutationCall {
	mediaId: number
	private: boolean
}

function connection(nodes: unknown[]) {
	return { nodes, pageInfo: { hasNextPage: false } }
}

/** The one query reads ten named pages of each credit connection. */
function staffPayload() {
	const staff: Record<string, unknown> = { ...STAFF }

	for (let page = 1; page <= 10; page += 1) {
		staff[`p${page}`] = connection(PRODUCTION_PAGES[page - 1] ?? [])
		staff[`v${page}`] = connection(VOICE_PAGES[page - 1] ?? [])
	}

	return staff
}

function handlers(calls: MutationCall[]) {
	return [
		anilist.query("routeStaffQuery", () =>
			HttpResponse.json({ data: { Staff: staffPayload() } })
		),
		anilist.mutation("AddToPlannedMutation", ({ variables }) => {
			const mediaId = Number(variables.mediaId)
			const isPrivate = variables.private === true
			void calls.push({ mediaId, private: isPrivate })

			return HttpResponse.json({
				data: {
					SaveMediaListEntry: {
						id: `9${mediaId}`,
						status: "PLANNING",
						private: isPrivate,
						media: {
							id: String(mediaId),
							mediaListEntry: entry(
								mediaId,
								mediaId === BERSERK.id ? "MANGA" : "ANIME",
								isPrivate
							),
						},
					},
				},
			})
		}),
		SuccessHandler,
	]
}

function row(credits: Locator, title: string): Locator {
	return credits.filter({ hasText: title })
}

test("listing every credit of a staff member once", async ({
	newPage,
	worker,
	goto,
	context,
}) => {
	worker.use(...handlers([]))
	// Electron keeps its session between runs, so the signed-out start is set up
	// here rather than assumed.
	await context.clearCookies()
	await using page = await newPage()
	await goto(page, `/staff/${STAFF_ID}`)

	const staffPage = await StaffPage.new(page)

	await expect(staffPage.progress).toHaveText("3 media")
	await expect(staffPage.credits).toHaveCount(3)
	await expect(page.getByText(FRIEREN.title)).toBeVisible()
	await expect(page.getByText(BERSERK.title)).toBeVisible()
	await expect(page.getByText(MONONOKE.title)).toHaveCount(1)
	await expect(
		page
			.getByTestId("staff-credit-badge")
			.filter({ hasText: "Production · Voice" })
	).toHaveCount(1)
	// Signed out, the rows offer nothing to click.
	await expect(staffPage.loginToEdit).toBeVisible()
	await expect(staffPage.addToPlanned).toHaveCount(0)
})

test("adding one credit to the planned list", async ({
	newPage,
	worker,
	goto,
	login,
}) => {
	const calls: MutationCall[] = []
	worker.use(...handlers(calls))
	await login(VIEWER)
	await using page = await newPage()
	await goto(page, `/staff/${STAFF_ID}`)

	const staffPage = await StaffPage.new(page)

	// Frieren is already tracked, so it is never offered.
	await expect(
		row(staffPage.credits, FRIEREN.title).getByRole("button")
	).toHaveCount(0)

	await row(staffPage.credits, BERSERK.title)
		.getByRole("button", { name: "Add to planned" })
		.click()

	await expect(staffPage.plannedBadge).toHaveCount(1)
	await expect(row(staffPage.credits, BERSERK.title)).toContainText("Planned")
	expect(calls).toEqual([{ mediaId: BERSERK.id, private: false }])
})

test("adding one credit privately", async ({
	newPage,
	worker,
	goto,
	login,
}) => {
	const calls: MutationCall[] = []
	worker.use(...handlers(calls))
	await login(VIEWER)
	await using page = await newPage()
	await goto(page, `/staff/${STAFF_ID}`)

	const staffPage = await StaffPage.new(page)

	// Submitted from the keyboard: the same form action, without depending on
	// where the row lands in a narrow viewport.
	await row(staffPage.credits, MONONOKE.title)
		.getByRole("button", { name: "Add as private" })
		.focus()
	await page.keyboard.press("Enter")

	await expect(staffPage.plannedBadge).toHaveCount(1)
	await expect(row(staffPage.credits, MONONOKE.title)).toContainText(
		"Planned private"
	)
	expect(calls).toEqual([{ mediaId: MONONOKE.id, private: true }])
})
