import { expect } from "@playwright/test"
import { HttpResponse } from "msw"

import { anilist, SuccessHandler, test } from "./fixtures"
import { StaffPage } from "./pages/StaffPage"

type MediaType = "ANIME" | "MANGA"

const STAFF_ID = 7
const STAFF_NAME = "Hayao Miyazaki"

const FRIEREN = { id: 1, title: "Sousou no Frieren" }
const BERSERK = { id: 2, title: "Berserk" }

/** A real image, without reaching for the network. */
const COVER =
	"data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"

const STAFF = {
	id: String(STAFF_ID),
	name: { userPreferred: STAFF_NAME },
	image: { large: COVER },
	languageV2: "Japanese",
	primaryOccupations: ["Director"],
}

interface CreditArgs {
	id: number
	onList?: boolean
	title: string
	type: MediaType
}

function credit({ id, onList, title, type }: CreditArgs) {
	return {
		id: String(id),
		type,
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

/** The one query reads the first page of staffMedia. */
function staffPayload() {
	return {
		...STAFF,
		staffMedia: {
			nodes: [
				// Frieren is already on the viewer's list, so it is dimmed but still listed.
				credit({ ...FRIEREN, type: "ANIME", onList: true }),
				credit({ ...BERSERK, type: "MANGA" }),
			],
		},
	}
}

test("listing the first page of staff credits", async ({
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

	await expect(staffPage.progress).toHaveText("2 media")
	await expect(staffPage.credits).toHaveCount(2)
	await expect(page.getByText(FRIEREN.title)).toBeVisible()
	await expect(page.getByText(BERSERK.title)).toBeVisible()
})
