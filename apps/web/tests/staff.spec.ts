import { expect } from "@playwright/test"
import { HttpResponse } from "msw"

import { anilist, SuccessHandler, test } from "./fixtures"
import { StaffPage } from "./pages/StaffPage"

type MediaType = "ANIME" | "MANGA"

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
		mediaListEntry:
			onList === true
				? {
						id: `9${id}`,
						private: false,
						progress: 0,
						score: 0,
						media: {
							id: String(id),
							type,
							status: "FINISHED",
							episodes: 12,
							chapters: null,
							duration: 24,
							nextAiringEpisode: null,
						},
					}
				: null,
	}
}

const PRODUCTION_PAGES = [
	// Frieren is already on the viewer's list, so it is dimmed but still listed.
	[
		credit({ ...FRIEREN, type: "ANIME", onList: true }),
		credit({ ...BERSERK, type: "MANGA" }),
	],
	[credit({ ...MONONOKE, type: "ANIME" })],
]

// Mononoke is also a voice credit, so it must appear once with both roles.
const VOICE_PAGES = [[credit({ ...MONONOKE, type: "ANIME" })]]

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

test("listing every credit of a staff member once", async ({
	newPage,
	worker,
	goto,
}) => {
	worker.use(
		anilist.query("routeStaffQuery", () =>
			HttpResponse.json({ data: { Staff: staffPayload() } })
		),
		SuccessHandler
	)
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
})
